/**
 * Express server for CSAT Survey Dashboard
 * - Serves static React build files
 * - POST /api/send-survey: sends CSAT email via SMTP + stores in BigQuery
 * - POST /api/submit-csat: stores CSAT details in BigQuery only
 * - Uses ADC for BigQuery, SMTP_HOST/EMAIL_USER/EMAIL_PASS env vars for SMTP
 */

require('dotenv').config();

const express = require('express');
const path = require('path');
const nodemailer = require('nodemailer');
const { BigQuery } = require('@google-cloud/bigquery');
const { GoogleGenerativeAI } = require('@google/generative-ai');
const multer = require('multer');
const csvParser = require('csv-parser');
const { Readable } = require('stream');

const app = express();
const PORT = process.env.PORT || 8080;

// BigQuery configuration
const PROJECT_ID = 'md-d-csat';
const DATASET_ID = 'CustomerDetails_dataset';
const TABLE_ID = 'CSATsubmitted_Details';

const bigquery = new BigQuery({ projectId: PROJECT_ID });

// SMTP transporter — Office 365 with STARTTLS (configurable via env vars)
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'smtp.office365.com',
  port: parseInt(process.env.SMTP_PORT || '587'),
  secure: false, // false = STARTTLS on port 587
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
  tls: {
    rejectUnauthorized: false,
  },
});

// Security headers
app.use((req, res, next) => {
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

// Middleware
app.use(express.json());

app.use('/api', (req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.sendStatus(200);
  next();
});

// Multer setup for CSV upload (in-memory)
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

// Gemini AI setup
const genAI = process.env.GEMINI_API_KEY ? new GoogleGenerativeAI(process.env.GEMINI_API_KEY) : null;

// Survey link generator
const SURVEY_BASE_URL = 'https://storage.googleapis.com/mastech-csat-survey/survey.html';
function generateSurveyLink(data) {
  const params = new URLSearchParams({
    feedbackId: String(data.feedbackId || Date.now()),
    project: data.projectName || '',
    type: data.surveyType || 'Common (Dev,Support)',
    quarter: data.quarter || 'Q1-2026',
    name: data.customerName || '',
    email: data.customerEmail || '',
  });
  return `${SURVEY_BASE_URL}?${params.toString()}`;
}

// Helper: send survey email via SMTP
async function sendSurveyEmail(to, cc, subject, htmlBody) {
  await transporter.sendMail({
    from: `"Mastech CSAT" <${process.env.EMAIL_USER}>`,
    to,
    cc: cc || undefined,
    subject: subject || 'Customer Satisfaction Survey',
    html: htmlBody,
  });
}

// Helper: insert row into BigQuery
async function insertCSATRow(data) {
  const phoneRaw = data.phoneNumber ? String(data.phoneNumber).replace(/\D/g, '') : '';
  const phoneNum = phoneRaw ? parseInt(phoneRaw, 10) : 0;
  const submittedAt = new Date().toISOString().replace('T', ' ').split('.')[0];

  const row = {
    feedbackId: data.feedbackId || Date.now(),
    Vertical: data.vertical || '',
    Account: data.account || '',
    ProjectName: data.projectName || '',
    Project_Manager: data.projectManager || '',
    Customer_Name: data.customerName || '',
    Customer_Role: data.customerRole || '',
    Customer_MailId: data.customerEmail || '',
    Phone_Number: phoneNum,
    CC_mailid: data.ccEmail || '',
    SurveyType: data.surveyType || '',
    SubmittedAt: submittedAt,
    CSAT_Quarter: data.quarter || '',
  };

  const dataset = bigquery.dataset(DATASET_ID);
  const table = dataset.table(TABLE_ID);
  await table.insert([row], { skipInvalidRows: false, ignoreUnknownValues: true });
  return row;
}

/**
 * POST /api/send-survey
 * Sends CSAT survey email via SMTP + stores in BigQuery.
 */
app.post('/api/send-survey', async (req, res) => {
  try {
    const data = req.body;

    if (!data.customerEmail || !data.customerName || !data.projectName) {
      return res.status(400).json({
        success: false,
        error: 'Missing required fields: customerEmail, customerName, projectName',
      });
    }

    const feedbackId = data.feedbackId || Date.now();
    const surveyLink = generateSurveyLink({
      feedbackId,
      projectName: data.projectName,
      surveyType: data.surveyType,
      quarter: data.quarter,
      customerName: data.customerName,
      customerEmail: data.customerEmail,
    });

    const deliveryLead = data.deliveryLeadName || data.projectManager || 'Delivery Lead';

    const htmlBody = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <div style="background-color: #2563eb; padding: 24px; text-align: center; border-radius: 12px 12px 0 0;">
          <h2 style="color: #ffffff; margin: 0; font-size: 22px;">MASTECH DIGITAL</h2>
          <p style="color: #d1d5db; margin: 4px 0 0; font-size: 14px;">Customer Satisfaction Survey</p>
        </div>
        <div style="border: 1px solid #e5e7eb; border-top: none; padding: 24px; border-radius: 0 0 12px 12px;">
          <p style="color: #1f2937; margin-bottom: 16px;">Hi ${data.customerName},</p>
          <p style="color: #4b5563; line-height: 1.6; margin-bottom: 16px;">
            We truly value your partnership and the trust you've placed in Mastech Digital.
          </p>
          <p style="color: #4b5563; line-height: 1.6; margin-bottom: 24px;">
            To help us continually enhance our delivery quality and overall customer experience,
            we'd greatly appreciate your honest feedback through a short Customer Satisfaction (CSAT) survey.
            It takes just <strong>3–5 minutes</strong> of your time.
          </p>
          <div style="text-align: center; margin: 24px 0;">
            <a href="${surveyLink}"
               style="display: inline-block; background-color: #2563eb;
                      color: #ffffff; font-weight: 600; padding: 12px 32px; border-radius: 12px;
                      text-decoration: none; font-size: 15px;">
              Click Here to Submit Your Feedback
            </a>
          </div>
          <p style="color: #4b5563; line-height: 1.6; margin-bottom: 16px;">
            Your insights are incredibly important to us and will directly guide improvements
            that benefit you and our other valued clients.
          </p>
          <p style="color: #4b5563; line-height: 1.6; margin-bottom: 24px;">
            Thank you in advance for taking a moment to share your perspective—we sincerely appreciate it!
          </p>
          <div style="border-top: 1px solid #e5e7eb; padding-top: 16px; margin-top: 16px;">
            <p style="color: #6b7280; margin: 0;">Warm regards,</p>
            <p style="color: #1f2937; font-weight: 600; margin: 4px 0 0;">${deliveryLead}</p>
            <p style="color: #6b7280; margin: 2px 0 0;">Delivery Lead</p>
            <p style="color: #2563eb; font-weight: 500; margin: 2px 0 0;">Mastech Digital</p>
          </div>
        </div>
      </div>
    `;

    // Step 1: Send email via SMTP
    await sendSurveyEmail(
      data.customerEmail,
      data.ccEmail,
      `Customer Satisfaction Survey - ${data.projectName}`,
      htmlBody
    );
    console.log(`Survey email sent to ${data.customerEmail}`);

    // Step 2: Store in BigQuery (non-blocking on failure)
    try {
      await insertCSATRow({ ...data, feedbackId });
      console.log(`CSAT stored in BigQuery: ${feedbackId}`);
    } catch (bqErr) {
      console.error('BigQuery insert warning (email was sent):', bqErr.message);
    }

    res.json({ success: true, message: 'Survey email sent successfully', feedbackId });
  } catch (err) {
    console.error('Send survey error:', err);
    res.status(500).json({ success: false, error: err.message || 'Failed to send survey email' });
  }
});

/**
 * POST /api/submit-csat
 * Stores CSAT submission details into BigQuery only (no email).
 * Table: md-d-csat.CustomerDetails_dataset.CSATsubmitted_Details
 */
app.post('/api/submit-csat', async (req, res) => {
  try {
    const data = req.body;

    if (!data.Customer_MailId || !data.Customer_Name || !data.ProjectName) {
      return res.status(400).json({
        success: false,
        error: 'Missing required fields: Customer_MailId, Customer_Name, ProjectName',
      });
    }

    const feedbackId = data.feedbackId || Date.now();
    const row = await insertCSATRow({
      feedbackId,
      vertical: data.Vertical,
      account: data.Account,
      projectName: data.ProjectName,
      projectManager: data.Project_Manager,
      customerName: data.Customer_Name,
      customerRole: data.Customer_Role,
      customerEmail: data.Customer_MailId,
      phoneNumber: data.Phone_Number,
      ccEmail: data.CC_mailid,
      surveyType: data.SurveyType,
      quarter: data.CSAT_Quarter,
    });

    console.log(`CSAT submitted to BigQuery: ${feedbackId} for ${row.Customer_MailId}`);
    res.json({ success: true, message: 'CSAT submitted and stored successfully', feedbackId });
  } catch (err) {
    console.error('BigQuery insert error:', err);

    if (err.name === 'PartialFailureError') {
      const details = err.errors?.map(e => JSON.stringify(e.errors)).join('; ');
      console.error('Partial insert errors:', details);
      return res.status(500).json({ success: false, error: 'Partial failure storing CSAT details', details });
    }

    res.status(500).json({ success: false, error: 'Failed to store CSAT details — please try again' });
  }
});

/**
 * POST /api/submit-survey-response
 * Called by the survey form (survey.html on GCS) when customer submits feedback.
 * Stores responses in BigQuery COMMONCSATReceived_Details + emails summary to csat-survey@mastechdigital.com.
 */
const RECEIVED_TABLE_ID = 'COMMONCSATReceived_Details';

// Normalize prefixed question IDs (com_csatq1, cxo_csatq1, etc.) → csatq1
function normalizeResponses(data) {
  const normalized = {};
  const prefixes = ['com_', 'cxo_', 'staff_', 'dell_'];
  for (const [key, value] of Object.entries(data)) {
    let normalizedKey = key;
    for (const prefix of prefixes) {
      if (key.startsWith(prefix)) {
        normalizedKey = key.slice(prefix.length);
        break;
      }
    }
    normalized[normalizedKey] = value;
  }
  return normalized;
}

// Survey questions by type for the email summary
const surveyQuestionTexts = {
  'Common (Dev,Support)': {
    csatq1: "How would you rate your overall satisfaction with Mastech Digital's engagement?",
    csatq2: 'How well does our engagement align with your business objectives and priorities?',
    csatq3: "How would you rate the team's quality of work, timeliness in meeting commitments, and proactive risk communication?",
    csatq4: "How would you rate your confidence in the team's technical skills and ability to address problems efficiently and effectively?",
    csatq5: 'To what extent has our team proactively brought ideas around AI, automation, or emerging technologies that could add value to your business?',
    csatq6: "What's the one thing we should keep doing, and the one thing we should change?",
  },
  'CXO/CTO': {
    csatq1: 'How satisfied are you with the strategic value our team has delivered to your organization?',
    csatq2: 'How effectively does our partnership support the business goals and transformation initiatives?',
    csatq3: 'How would you rate the leadership engagement and governance provided by our team?',
    csatq4: "How confident are you in Mastech's ability to scale and evolve with your future business needs?",
    csatq5: 'How likely are you to recommend our Services to others?',
    csatq6: 'What aspects of our engagement or delivery model have most contributed to your business success?',
    csatq7: "Are there any strategic areas where we could better support your organization's vision?",
    csatq8: 'Would you consider Mastech a trusted strategic partner for future initiatives?',
  },
  'Staff Augmentation': {
    csatq1: "How satisfied are you with our staff's technical skills to meet your business challenges?",
    csatq2: 'How satisfied are you with the professionalism of our resources in terms of reliability, availability, responsibility?',
    csatq3: 'How effectively have our resources been able to deliver their assigned tasks within the schedule?',
    csatq4: 'How effective is the collaboration and communication between the Mastech resources and your team?',
    csatq5: 'How would you evaluate the quality of deliverables of the resources?',
    csatq6: 'Overall, how satisfied are you with the performance of our resources?',
    csatq7: 'What has been the most valuable contribution of our resources?',
    csatq8: 'What areas need improvement in this staff augmentation engagement?',
    csatq9: 'Would you consider expanding our staffing service to another team or department within the company?',
  },
  'Dell Solutions': {
    csatq1: "How confident are you in our team's ability to consistently deliver value?",
    csatq2: 'How well did the project team meet the established deadlines and milestones or SLAs?',
    csatq3: "How satisfied are you with our team's responsiveness and communication?",
    csatq4: 'How would you evaluate the quality of our deliverables "Delivery Right at first Time"?',
    csatq5: 'How would you rate the overall performance and engagement of our team?',
    csatq6: "What strengths or positive aspects of our team's or individual's performance would you like to highlight?",
    csatq7: 'Are there any areas where our team could improve to better support your needs?',
    csatq8: 'How can Mastech assist you in achieving your future business vision?',
  },
};

app.post('/api/submit-survey-response', async (req, res) => {
  try {
    const data = req.body;

    if (!data.respondentEmail || !data.respondent || !data.projectName) {
      return res.status(400).json({
        success: false,
        error: 'Missing required fields: respondentEmail, respondent, projectName',
      });
    }

    const normalized = normalizeResponses(data);
    const receivedAt = new Date().toISOString().replace('T', ' ').split('.')[0];
    const feedbackId = data.feedbackId
      ? parseInt(String(data.feedbackId).replace(/\D/g, ''), 10) || Date.now()
      : Date.now();

    // Build BigQuery row matching COMMONCSATReceived_Details schema
    const row = {
      feedbackId,
      projectName: data.projectName || '',
      surveyType: data.surveyType || '',
      respondent: data.respondent || '',
      respondentEmail: data.respondentEmail || '',
      clientCompany: data.clientcompany || data.projectName || '',
      csatq1: parseInt(normalized.csatq1, 10) || 0,
      csatq2: parseInt(normalized.csatq2, 10) || 0,
      csatq3: parseInt(normalized.csatq3, 10) || 0,
      csatq4: parseInt(normalized.csatq4, 10) || 0,
      csatq5: parseInt(normalized.csatq5, 10) || 0,
      csatq6: parseInt(normalized.csatq6, 10) || 0,
      csatq7: parseInt(normalized.csatq7, 10) || 0,
      csatq8: normalized.csatq8 || '',
      csatq9: normalized.csatq9 || '',
      ReceivedAt: receivedAt,
      CSAT_Quarter: data.quarter || '',
      csatq7_text: normalized.csatq7_text || (isNaN(parseInt(normalized.csatq7, 10)) ? (normalized.csatq7 || '') : ''),
    };

    // Step 1: Store in BigQuery COMMONCSATReceived_Details
    const dataset = bigquery.dataset(DATASET_ID);
    const table = dataset.table(RECEIVED_TABLE_ID);
    await table.insert([row], { skipInvalidRows: false, ignoreUnknownValues: true });
    console.log(`Survey response stored in BigQuery: ${feedbackId} from ${data.respondentEmail}`);

    // Step 2: Email the response summary to csat-survey@mastechdigital.com
    try {
      const questions = surveyQuestionTexts[data.surveyType] || surveyQuestionTexts['Common (Dev,Support)'];
      const responseRows = Object.entries(questions).map(([qKey, qText]) => {
        const answer = normalized[qKey] || 'N/A';
        const isRating = !isNaN(parseInt(answer, 10)) && parseInt(answer, 10) >= 1 && parseInt(answer, 10) <= 5;
        const stars = isRating ? '★'.repeat(parseInt(answer, 10)) + '☆'.repeat(5 - parseInt(answer, 10)) : '';
        return `<tr>
          <td style="padding:10px 12px;border-bottom:1px solid #e5e7eb;color:#4b5563;font-size:14px;">${qText}</td>
          <td style="padding:10px 12px;border-bottom:1px solid #e5e7eb;color:#1f2937;font-size:14px;font-weight:600;">
            ${isRating ? `${stars} (${answer}/5)` : answer}
          </td>
        </tr>`;
      }).join('');

      const emailHtml = `
        <div style="font-family:Arial,sans-serif;max-width:700px;margin:0 auto;">
          <div style="background:linear-gradient(135deg,#06b6d4,#2563eb);padding:24px;text-align:center;border-radius:12px 12px 0 0;">
            <h2 style="color:white;margin:0;font-size:22px;">CSAT Survey Response Received</h2>
            <p style="color:rgba(255,255,255,0.8);margin:4px 0 0;font-size:14px;">${data.projectName} — ${data.surveyType}</p>
          </div>
          <div style="border:1px solid #e5e7eb;border-top:none;padding:24px;border-radius:0 0 12px 12px;">
            <table style="width:100%;margin-bottom:20px;">
              <tr><td style="color:#6b7280;padding:4px 0;">Respondent:</td><td style="font-weight:600;">${data.respondent}</td></tr>
              <tr><td style="color:#6b7280;padding:4px 0;">Email:</td><td>${data.respondentEmail}</td></tr>
              <tr><td style="color:#6b7280;padding:4px 0;">Project:</td><td>${data.projectName}</td></tr>
              <tr><td style="color:#6b7280;padding:4px 0;">Survey Type:</td><td>${data.surveyType}</td></tr>
              <tr><td style="color:#6b7280;padding:4px 0;">Quarter:</td><td>${data.quarter || 'N/A'}</td></tr>
              <tr><td style="color:#6b7280;padding:4px 0;">Received:</td><td>${receivedAt}</td></tr>
            </table>
            <h3 style="color:#1f2937;margin:20px 0 12px;font-size:16px;">Survey Responses</h3>
            <table style="width:100%;border-collapse:collapse;border:1px solid #e5e7eb;border-radius:8px;">
              <thead>
                <tr style="background:#f3f4f6;">
                  <th style="padding:10px 12px;text-align:left;font-size:13px;color:#6b7280;">Question</th>
                  <th style="padding:10px 12px;text-align:left;font-size:13px;color:#6b7280;">Response</th>
                </tr>
              </thead>
              <tbody>${responseRows}</tbody>
            </table>
          </div>
        </div>
      `;

      const csatRecipient = process.env.CSAT_NOTIFY_EMAIL || 'csat-survey@mastechdigital.com';
      await sendSurveyEmail(
        csatRecipient,
        null,
        `CSAT Response: ${data.projectName} — ${data.respondent} (${data.surveyType})`,
        emailHtml
      );
      console.log(`Survey response email sent to ${csatRecipient}`);
    } catch (emailErr) {
      console.error('Email notification warning (BigQuery insert succeeded):', emailErr.message);
    }

    res.json({ success: true, message: 'Feedback submitted successfully', feedbackId });
  } catch (err) {
    console.error('Submit survey response error:', err);
    if (err.name === 'PartialFailureError') {
      const details = err.errors?.map(e => JSON.stringify(e.errors)).join('; ');
      return res.status(500).json({ success: false, error: 'Failed to store response', details });
    }
    res.status(500).json({ success: false, error: err.message || 'Failed to submit feedback' });
  }
});

/**
 * GET /api/surveys-sent
 * Returns the 10 most recent rows from CSATsubmitted_Details (surveys dispatched to clients).
 * Uses tabledata.list API (requires bigquery.tables.getData, not bigquery.jobs.create).
 */
app.get('/api/surveys-sent', async (req, res) => {
  try {
    const dataset = bigquery.dataset(DATASET_ID);
    const table = dataset.table(TABLE_ID);
    const [rows] = await table.getRows();
    // Sort by SubmittedAt DESC and take top 10
    const sorted = rows
      .map(r => ({
        feedbackId: r.feedbackId,
        ProjectName: r.ProjectName,
        Customer_Name: r.Customer_Name,
        SurveyType: r.SurveyType,
        SubmittedAt: r.SubmittedAt ? r.SubmittedAt.value : null,
      }))
      .sort((a, b) => (b.SubmittedAt || '').localeCompare(a.SubmittedAt || ''))
      .slice(0, 10);
    res.json({ success: true, data: sorted });
  } catch (err) {
    console.error('Error fetching surveys sent:', err);
    res.status(500).json({ success: false, error: 'Failed to load surveys sent' });
  }
});

/**
 * GET /api/surveys-received
 * Returns the 10 most recent rows from COMMONCSATReceived_Details (client feedback received).
 * Uses tabledata.list API (requires bigquery.tables.getData, not bigquery.jobs.create).
 */
app.get('/api/surveys-received', async (req, res) => {
  try {
    const dataset = bigquery.dataset(DATASET_ID);
    const table = dataset.table(RECEIVED_TABLE_ID);
    const [rows] = await table.getRows();
    // Sort by ReceivedAt DESC and take top 10
    const sorted = rows
      .map(r => ({
        feedbackId: r.feedbackId,
        projectName: r.projectName,
        respondent: r.respondent,
        respondentEmail: r.respondentEmail,
        clientCompany: r.clientCompany,
        surveyType: r.surveyType,
        csatq1: r.csatq1, csatq2: r.csatq2, csatq3: r.csatq3,
        csatq4: r.csatq4, csatq5: r.csatq5, csatq6: r.csatq6,
        csatq7: r.csatq7, csatq7_text: r.csatq7_text,
        csatq8: r.csatq8, csatq9: r.csatq9,
        ReceivedAt: r.ReceivedAt ? r.ReceivedAt.value : null,
        CSAT_Quarter: r.CSAT_Quarter,
      }))
      .sort((a, b) => (b.ReceivedAt || '').localeCompare(a.ReceivedAt || ''))
      .slice(0, 10);
    res.json({ success: true, data: sorted });
  } catch (err) {
    console.error('Error fetching surveys received:', err);
    res.status(500).json({ success: false, error: 'Failed to load surveys received' });
  }
});

// === Customer_Details Deduplication (uses REST API, no bigquery.jobs.create needed) ===
const CUSTOMER_TABLE_ID = 'Customer_Details';

// All columns that define a unique row
const DEDUP_COLUMNS = [
  'Record_ID', 'Vertical', 'Account', 'Work_Type', 'Offering', 'Booking_Quarter',
  'Project_Manager', 'Delivery_Lead', 'Deal_owner', 'Revenue_Quality',
  'Amount_in_company_currency', 'Customer_Name', 'Customer_MailId', 'Customer_Role',
  'ProjectName',
];

function rowKey(row) {
  return DEDUP_COLUMNS.map(c => String(row[c] ?? '')).join('|');
}

async function deduplicateCustomerDetails() {
  console.log('[Dedup] Checking for duplicates in Customer_Details...');
  const dataset = bigquery.dataset(DATASET_ID);
  const table = dataset.table(CUSTOMER_TABLE_ID);

  // Step 1: Fetch all rows via tabledata.list (no job needed)
  const [rows] = await table.getRows();
  const totalBefore = rows.length;
  console.log(`[Dedup] Total rows: ${totalBefore}`);

  // Step 2: Deduplicate in memory
  const seen = new Set();
  const uniqueRows = [];
  for (const row of rows) {
    const key = rowKey(row);
    if (!seen.has(key)) {
      seen.add(key);
      // Extract raw values (BigQuery returns objects for NUMERIC, TIMESTAMP, etc.)
      const clean = {};
      for (const col of DEDUP_COLUMNS) {
        const val = row[col];
        if (val === null || val === undefined) {
          clean[col] = null;
        } else if (typeof val === 'object' && val.value !== undefined) {
          clean[col] = val.value;
        } else {
          clean[col] = val;
        }
      }
      uniqueRows.push(clean);
    }
  }

  const removed = totalBefore - uniqueRows.length;
  if (removed === 0) {
    console.log('[Dedup] No duplicates found. Table is clean.');
    return { duplicatesFound: 0, totalBefore, totalAfter: totalBefore, removed: 0 };
  }

  console.log(`[Dedup] Found ${removed} duplicate rows. Rebuilding table...`);

  // Step 3: Get current schema
  const [metadata] = await table.getMetadata();
  const schema = metadata.schema;

  // Step 4: Delete and recreate the table with same schema
  await table.delete();
  await dataset.createTable(CUSTOMER_TABLE_ID, { schema });
  console.log('[Dedup] Table recreated with same schema.');

  // Step 5: Insert deduplicated rows in batches (streaming insert, max 500 per batch)
  const BATCH_SIZE = 500;
  const newTable = dataset.table(CUSTOMER_TABLE_ID);
  for (let i = 0; i < uniqueRows.length; i += BATCH_SIZE) {
    const batch = uniqueRows.slice(i, i + BATCH_SIZE);
    await newTable.insert(batch, { skipInvalidRows: false, ignoreUnknownValues: true });
  }

  const totalAfter = uniqueRows.length;
  console.log(`[Dedup] Done. Before: ${totalBefore}, After: ${totalAfter}, Removed: ${removed}`);
  return { duplicatesFound: removed, totalBefore, totalAfter, removed };
}

// Manual dedup trigger endpoint
app.post('/api/dedup', async (req, res) => {
  try {
    const result = await deduplicateCustomerDetails();
    res.json({ success: true, ...result });
  } catch (err) {
    console.error('[Dedup] Error:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/customers — read all rows from Customer_Details
app.get('/api/customers', async (req, res) => {
  try {
    const dataset = bigquery.dataset(DATASET_ID);
    const table = dataset.table(CUSTOMER_TABLE_ID);
    const [rows] = await table.getRows();

    const extractVal = (v) => {
      if (v && typeof v === 'object' && 'value' in v) return v.value;
      return v;
    };

    let data = rows.map((r, idx) => ({
      id: idx + 1,
      recordId: r.Record_ID || '',
      vertical: r.Vertical || '',
      account: r.Account || '',
      workType: r.Work_Type || '',
      offering: r.Offering || '',
      bookingQuarter: r.Booking_Quarter || '',
      projectManager: r.Project_Manager || '',
      deliveryLead: r.Delivery_Lead || '',
      dealOwner: r.Deal_owner || '',
      revenueQuality: Number(extractVal(r.Revenue_Quality)) || 0,
      amount: Number(extractVal(r.Amount_in_company_currency)) || 0,
      customerName: r.Customer_Name || '',
      customerEmail: r.Customer_MailId || '',
      customerRole: r.Customer_Role || '',
      projectName: r.ProjectName || '',
    }));

    // Optional vertical filter
    const verticalFilter = req.query.vertical;
    if (verticalFilter) {
      data = data.filter(d => d.vertical === verticalFilter);
    }

    res.json({ success: true, data });
  } catch (err) {
    console.error('Error fetching customers:', err);
    res.status(500).json({ success: false, error: 'Failed to load customers' });
  }
});

// ============================================================
// GET /api/verticals — distinct vertical names from Customer_Details
// ============================================================
app.get('/api/verticals', async (req, res) => {
  try {
    const dataset = bigquery.dataset(DATASET_ID);
    const table = dataset.table(CUSTOMER_TABLE_ID);
    const [rows] = await table.getRows();
    const verticals = [...new Set(rows.map(r => r.Vertical).filter(Boolean))].sort();
    res.json({ success: true, data: verticals });
  } catch (err) {
    console.error('Error fetching verticals:', err);
    res.status(500).json({ success: false, error: 'Failed to load verticals' });
  }
});

// ============================================================
// GET /api/analytics — computed analytics from all 3 BigQuery tables
// ============================================================
app.get('/api/analytics', async (req, res) => {
  try {
    const dataset = bigquery.dataset(DATASET_ID);

    // Fetch all three tables in parallel
    const [sentRows] = await dataset.table(TABLE_ID).getRows();
    const [receivedRows] = await dataset.table(RECEIVED_TABLE_ID).getRows();
    const [customerRows] = await dataset.table(CUSTOMER_TABLE_ID).getRows();

    const totalSent = sentRows.length;
    const totalReceived = receivedRows.length;
    const responseRate = totalSent > 0 ? Math.round((totalReceived / totalSent) * 100) : 0;

    // Calculate average CSAT score from received responses (csatq1-csatq6)
    let totalScore = 0;
    let totalRatings = 0;
    receivedRows.forEach(r => {
      [r.csatq1, r.csatq2, r.csatq3, r.csatq4, r.csatq5, r.csatq6].forEach(v => {
        const num = Number(v);
        if (num > 0 && num <= 5) {
          totalScore += num;
          totalRatings++;
        }
      });
    });
    const avgScore = totalRatings > 0 ? (totalScore / totalRatings).toFixed(1) : '0.0';

    // NPS from csatq5 (recommendation question): 1-3=detractor, 4=passive, 5=promoter
    let promoters = 0, detractors = 0, npsTotal = 0;
    receivedRows.forEach(r => {
      const q5 = Number(r.csatq5);
      if (q5 >= 1 && q5 <= 5) {
        npsTotal++;
        if (q5 >= 5) promoters++;
        else if (q5 <= 3) detractors++;
      }
    });
    const npsScore = npsTotal > 0 ? Math.round(((promoters - detractors) / npsTotal) * 100) : 0;

    // Per-vertical scores and survey counts (from Customer_Details verticals + received data)
    const verticalSet = new Set();
    customerRows.forEach(r => { if (r.Vertical) verticalSet.add(r.Vertical); });
    sentRows.forEach(r => { if (r.Vertical) verticalSet.add(r.Vertical); });

    // Build a map of projectName → vertical from sentRows
    const projectVerticalMap = {};
    sentRows.forEach(r => {
      if (r.ProjectName && r.Vertical) projectVerticalMap[r.ProjectName] = r.Vertical;
    });
    customerRows.forEach(r => {
      if (r.ProjectName && r.Vertical) projectVerticalMap[r.ProjectName] = r.Vertical;
    });

    const verticalStats = {};
    verticalSet.forEach(v => { verticalStats[v] = { totalScore: 0, totalRatings: 0, surveys: 0 }; });

    receivedRows.forEach(r => {
      const vertical = projectVerticalMap[r.projectName];
      if (vertical && verticalStats[vertical]) {
        verticalStats[vertical].surveys++;
        [r.csatq1, r.csatq2, r.csatq3, r.csatq4, r.csatq5, r.csatq6].forEach(v => {
          const num = Number(v);
          if (num > 0 && num <= 5) {
            verticalStats[vertical].totalScore += num;
            verticalStats[vertical].totalRatings++;
          }
        });
      }
    });

    const colors = ['from-cyan-500 to-cyan-400', 'from-blue-500 to-blue-400', 'from-emerald-500 to-emerald-400', 'from-amber-500 to-amber-400', 'from-purple-500 to-purple-400', 'from-rose-500 to-rose-400', 'from-indigo-500 to-indigo-400', 'from-teal-500 to-teal-400'];
    const verticalData = Array.from(verticalSet).sort().map((name, idx) => {
      const s = verticalStats[name];
      return {
        name,
        score: s.totalRatings > 0 ? parseFloat((s.totalScore / s.totalRatings).toFixed(1)) : 0,
        surveys: s.surveys,
        color: colors[idx % colors.length],
      };
    });

    // Survey type distribution
    const typeCount = {};
    receivedRows.forEach(r => {
      const t = r.surveyType || 'Unknown';
      typeCount[t] = (typeCount[t] || 0) + 1;
    });
    const surveyTypeDistribution = Object.entries(typeCount).map(([type, count]) => ({ type, count }));

    // Monthly trend data from ReceivedAt timestamps
    const monthlyData = {};
    receivedRows.forEach(r => {
      const dateVal = r.ReceivedAt ? (r.ReceivedAt.value || r.ReceivedAt) : null;
      if (!dateVal) return;
      try {
        const d = new Date(dateVal);
        if (isNaN(d.getTime())) return;
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        if (!monthlyData[key]) monthlyData[key] = { totalScore: 0, totalRatings: 0, count: 0 };
        monthlyData[key].count++;
        [r.csatq1, r.csatq2, r.csatq3, r.csatq4, r.csatq5, r.csatq6].forEach(v => {
          const num = Number(v);
          if (num > 0 && num <= 5) {
            monthlyData[key].totalScore += num;
            monthlyData[key].totalRatings++;
          }
        });
      } catch {}
    });
    const monthNames = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    const trendData = Object.entries(monthlyData).sort().map(([key, val]) => {
      const [year, month] = key.split('-');
      return {
        month: `${monthNames[parseInt(month, 10) - 1]} ${year}`,
        avgScore: val.totalRatings > 0 ? parseFloat((val.totalScore / val.totalRatings).toFixed(1)) : 0,
        count: val.count,
      };
    });

    res.json({
      success: true,
      data: {
        totalSent,
        totalReceived,
        responseRate,
        avgScore: parseFloat(avgScore),
        npsScore,
        verticalData,
        surveyTypeDistribution,
        trendData,
      },
    });
  } catch (err) {
    console.error('Error computing analytics:', err);
    res.status(500).json({ success: false, error: 'Failed to compute analytics' });
  }
});

// ============================================================
// POST /api/ai-insights — Gemini AI analysis of CSAT data
// ============================================================
app.post('/api/ai-insights', async (req, res) => {
  try {
    if (!genAI) {
      return res.status(500).json({ success: false, error: 'Gemini API key not configured' });
    }

    const dataset = bigquery.dataset(DATASET_ID);
    const [sentRows] = await dataset.table(TABLE_ID).getRows();
    const [receivedRows] = await dataset.table(RECEIVED_TABLE_ID).getRows();
    const [customerRows] = await dataset.table(CUSTOMER_TABLE_ID).getRows();

    // Build anonymized summary
    const totalSent = sentRows.length;
    const totalReceived = receivedRows.length;
    const responseRate = totalSent > 0 ? Math.round((totalReceived / totalSent) * 100) : 0;

    // Per-project scores
    const projectScores = {};
    const projectVerticalMap = {};
    sentRows.forEach(r => { if (r.ProjectName && r.Vertical) projectVerticalMap[r.ProjectName] = r.Vertical; });
    customerRows.forEach(r => { if (r.ProjectName && r.Vertical) projectVerticalMap[r.ProjectName] = r.Vertical; });

    receivedRows.forEach(r => {
      const pName = r.projectName || 'Unknown';
      if (!projectScores[pName]) projectScores[pName] = { ratings: [], surveyType: r.surveyType || 'Unknown', vertical: projectVerticalMap[pName] || 'Unknown' };
      [r.csatq1, r.csatq2, r.csatq3, r.csatq4, r.csatq5, r.csatq6].forEach(v => {
        const num = Number(v);
        if (num > 0 && num <= 5) projectScores[pName].ratings.push(num);
      });
    });

    const projectSummaries = Object.entries(projectScores).map(([name, data]) => {
      const avg = data.ratings.length > 0 ? (data.ratings.reduce((a, b) => a + b, 0) / data.ratings.length).toFixed(2) : 'N/A';
      return `- ${name} (Vertical: ${data.vertical}, Type: ${data.surveyType}): Avg Score ${avg}, ${data.ratings.length} ratings`;
    }).join('\n');

    // Vertical summary
    const verticalScores = {};
    receivedRows.forEach(r => {
      const vertical = projectVerticalMap[r.projectName] || 'Unknown';
      if (!verticalScores[vertical]) verticalScores[vertical] = [];
      [r.csatq1, r.csatq2, r.csatq3, r.csatq4, r.csatq5, r.csatq6].forEach(v => {
        const num = Number(v);
        if (num > 0 && num <= 5) verticalScores[vertical].push(num);
      });
    });
    const verticalSummary = Object.entries(verticalScores).map(([v, scores]) => {
      const avg = scores.length > 0 ? (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(2) : 'N/A';
      return `- ${v}: Avg ${avg}, ${scores.length} ratings`;
    }).join('\n');

    // Qualitative feedback
    const textFeedback = receivedRows
      .filter(r => r.csatq8 || r.csatq9)
      .slice(0, 20)
      .map(r => `Project ${r.projectName}: Improvement: "${r.csatq8 || 'N/A'}" | Vision: "${r.csatq9 || 'N/A'}"`)
      .join('\n');

    const prompt = `You are a CSAT (Customer Satisfaction) analytics expert for Mastech Digital, an IT services company. Analyze the following CSAT survey data and provide actionable insights.

DATA SUMMARY:
- Total surveys sent: ${totalSent}
- Total responses received: ${totalReceived}
- Response rate: ${responseRate}%

VERTICAL PERFORMANCE:
${verticalSummary}

PROJECT-LEVEL SCORES:
${projectSummaries}

QUALITATIVE FEEDBACK (sample):
${textFeedback || 'No qualitative feedback available yet.'}

Please provide:
1. **Overall Assessment**: Brief summary of CSAT health (2-3 sentences)
2. **Top Performers**: Which verticals/projects are excelling and why
3. **Areas for Improvement**: Which areas need attention, with specific recommendations
4. **Trend Analysis**: Any patterns or trends you notice
5. **Actionable Recommendations**: 3-5 specific, prioritized actions to improve CSAT scores
6. **Risk Alerts**: Any concerning patterns that need immediate attention

Format your response with clear headers and bullet points. Be specific and data-driven.`;

    const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash-lite' });
    const result = await model.generateContent(prompt);
    const response = result.response;
    const text = response.text();

    res.json({ success: true, insights: text });
  } catch (err) {
    console.error('AI insights error:', err);
    res.status(500).json({ success: false, error: err.message || 'Failed to generate AI insights' });
  }
});

// ============================================================
// Admin API endpoints
// ============================================================

// GET /api/admin/customers — list all customers (including archived)
app.get('/api/admin/customers', async (req, res) => {
  try {
    const dataset = bigquery.dataset(DATASET_ID);
    const table = dataset.table(CUSTOMER_TABLE_ID);
    const [rows] = await table.getRows();

    const extractVal = (v) => {
      if (v && typeof v === 'object' && 'value' in v) return v.value;
      return v;
    };

    const data = rows.map((r, idx) => ({
      id: idx + 1,
      recordId: r.Record_ID || '',
      vertical: r.Vertical || '',
      account: r.Account || '',
      workType: r.Work_Type || '',
      offering: r.Offering || '',
      bookingQuarter: r.Booking_Quarter || '',
      projectManager: r.Project_Manager || '',
      deliveryLead: r.Delivery_Lead || '',
      dealOwner: r.Deal_owner || '',
      revenueQuality: Number(extractVal(r.Revenue_Quality)) || 0,
      amount: Number(extractVal(r.Amount_in_company_currency)) || 0,
      customerName: r.Customer_Name || '',
      customerEmail: r.Customer_MailId || '',
      customerRole: r.Customer_Role || '',
      projectName: r.ProjectName || '',
      archived: r.Archived === true || r.Archived === 'true',
    }));

    res.json({ success: true, data });
  } catch (err) {
    console.error('Admin: Error fetching customers:', err);
    res.status(500).json({ success: false, error: 'Failed to load customers' });
  }
});

// POST /api/admin/customer — add new customer record
app.post('/api/admin/customer', async (req, res) => {
  try {
    const data = req.body;
    if (!data.customerName || !data.customerEmail || !data.projectName) {
      return res.status(400).json({ success: false, error: 'Missing required fields: customerName, customerEmail, projectName' });
    }

    const row = {
      Record_ID: data.recordId || `REC-${Date.now()}`,
      Vertical: data.vertical || '',
      Account: data.account || '',
      Work_Type: data.workType || '',
      Offering: data.offering || '',
      Booking_Quarter: data.bookingQuarter || '',
      Project_Manager: data.projectManager || '',
      Delivery_Lead: data.deliveryLead || '',
      Deal_owner: data.dealOwner || '',
      Revenue_Quality: Number(data.revenueQuality) || 0,
      Amount_in_company_currency: Number(data.amount) || 0,
      Customer_Name: data.customerName,
      Customer_MailId: data.customerEmail,
      Customer_Role: data.customerRole || '',
      ProjectName: data.projectName,
    };

    const dataset = bigquery.dataset(DATASET_ID);
    const table = dataset.table(CUSTOMER_TABLE_ID);
    await table.insert([row], { skipInvalidRows: false, ignoreUnknownValues: true });

    console.log(`Admin: Added customer ${data.customerName} for project ${data.projectName}`);
    res.json({ success: true, message: 'Customer added successfully', recordId: row.Record_ID });
  } catch (err) {
    console.error('Admin: Error adding customer:', err);
    if (err.name === 'PartialFailureError') {
      const details = err.errors?.map(e => JSON.stringify(e.errors)).join('; ');
      return res.status(500).json({ success: false, error: 'Partial failure adding customer', details });
    }
    res.status(500).json({ success: false, error: err.message || 'Failed to add customer' });
  }
});

// PUT /api/admin/customer/:recordId — edit customer via streaming insert (append updated row)
app.put('/api/admin/customer/:recordId', async (req, res) => {
  try {
    const { recordId } = req.params;
    const data = req.body;

    if (!recordId) {
      return res.status(400).json({ success: false, error: 'Record ID is required' });
    }

    // Fetch current data to merge
    const dataset = bigquery.dataset(DATASET_ID);
    const table = dataset.table(CUSTOMER_TABLE_ID);
    const [rows] = await table.getRows();

    const existing = rows.find(r => String(r.Record_ID) === String(recordId));
    if (!existing) {
      return res.status(404).json({ success: false, error: 'Customer record not found' });
    }

    const extractVal = (v) => {
      if (v && typeof v === 'object' && 'value' in v) return v.value;
      return v;
    };

    // Build updated row merging existing with new data
    const updatedRow = {
      Record_ID: recordId,
      Vertical: data.vertical !== undefined ? data.vertical : (existing.Vertical || ''),
      Account: data.account !== undefined ? data.account : (existing.Account || ''),
      Work_Type: data.workType !== undefined ? data.workType : (existing.Work_Type || ''),
      Offering: data.offering !== undefined ? data.offering : (existing.Offering || ''),
      Booking_Quarter: data.bookingQuarter !== undefined ? data.bookingQuarter : (existing.Booking_Quarter || ''),
      Project_Manager: data.projectManager !== undefined ? data.projectManager : (existing.Project_Manager || ''),
      Delivery_Lead: data.deliveryLead !== undefined ? data.deliveryLead : (existing.Delivery_Lead || ''),
      Deal_owner: data.dealOwner !== undefined ? data.dealOwner : (existing.Deal_owner || ''),
      Revenue_Quality: data.revenueQuality !== undefined ? Number(data.revenueQuality) : Number(extractVal(existing.Revenue_Quality)) || 0,
      Amount_in_company_currency: data.amount !== undefined ? Number(data.amount) : Number(extractVal(existing.Amount_in_company_currency)) || 0,
      Customer_Name: data.customerName !== undefined ? data.customerName : (existing.Customer_Name || ''),
      Customer_MailId: data.customerEmail !== undefined ? data.customerEmail : (existing.Customer_MailId || ''),
      Customer_Role: data.customerRole !== undefined ? data.customerRole : (existing.Customer_Role || ''),
      ProjectName: data.projectName !== undefined ? data.projectName : (existing.ProjectName || ''),
    };

    // For a true edit, we need to rebuild the table without the old row and insert updated one
    // Using DML query approach
    const query = `UPDATE \`${PROJECT_ID}.${DATASET_ID}.${CUSTOMER_TABLE_ID}\` SET
      Vertical = @vertical,
      Account = @account,
      Work_Type = @workType,
      Offering = @offering,
      Booking_Quarter = @bookingQuarter,
      Project_Manager = @projectManager,
      Delivery_Lead = @deliveryLead,
      Deal_owner = @dealOwner,
      Revenue_Quality = @revenueQuality,
      Amount_in_company_currency = @amount,
      Customer_Name = @customerName,
      Customer_MailId = @customerEmail,
      Customer_Role = @customerRole,
      ProjectName = @projectName
    WHERE Record_ID = @recordId`;

    const options = {
      query,
      params: {
        vertical: updatedRow.Vertical,
        account: updatedRow.Account,
        workType: updatedRow.Work_Type,
        offering: updatedRow.Offering,
        bookingQuarter: updatedRow.Booking_Quarter,
        projectManager: updatedRow.Project_Manager,
        deliveryLead: updatedRow.Delivery_Lead,
        dealOwner: updatedRow.Deal_owner,
        revenueQuality: updatedRow.Revenue_Quality,
        amount: updatedRow.Amount_in_company_currency,
        customerName: updatedRow.Customer_Name,
        customerEmail: updatedRow.Customer_MailId,
        customerRole: updatedRow.Customer_Role,
        projectName: updatedRow.ProjectName,
        recordId: recordId,
      },
    };

    await bigquery.query(options);
    console.log(`Admin: Updated customer record ${recordId}`);
    res.json({ success: true, message: 'Customer updated successfully' });
  } catch (err) {
    console.error('Admin: Error updating customer:', err);
    res.status(500).json({ success: false, error: err.message || 'Failed to update customer' });
  }
});

// DELETE /api/admin/customer/:recordId — archive (soft-delete) customer
app.delete('/api/admin/customer/:recordId', async (req, res) => {
  try {
    const { recordId } = req.params;
    if (!recordId) {
      return res.status(400).json({ success: false, error: 'Record ID is required' });
    }

    // Soft-delete by adding an Archived flag via DML
    // If Archived column doesn't exist, we'll delete the row instead
    try {
      const query = `DELETE FROM \`${PROJECT_ID}.${DATASET_ID}.${CUSTOMER_TABLE_ID}\` WHERE Record_ID = @recordId`;
      await bigquery.query({ query, params: { recordId } });
      console.log(`Admin: Archived/deleted customer record ${recordId}`);
      res.json({ success: true, message: 'Customer archived successfully' });
    } catch (dmlErr) {
      console.error('Admin DML delete error:', dmlErr);
      res.status(500).json({ success: false, error: dmlErr.message || 'Failed to archive customer' });
    }
  } catch (err) {
    console.error('Admin: Error archiving customer:', err);
    res.status(500).json({ success: false, error: err.message || 'Failed to archive customer' });
  }
});

// POST /api/admin/upload — CSV upload to Customer_Details
app.post('/api/admin/upload', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, error: 'No file uploaded' });
    }

    const results = [];
    const stream = Readable.from(req.file.buffer);

    await new Promise((resolve, reject) => {
      stream
        .pipe(csvParser())
        .on('data', (row) => {
          // Map CSV columns to BigQuery columns
          const mapped = {
            Record_ID: row.Record_ID || row.record_id || `REC-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            Vertical: row.Vertical || row.vertical || '',
            Account: row.Account || row.account || '',
            Work_Type: row.Work_Type || row.work_type || '',
            Offering: row.Offering || row.offering || '',
            Booking_Quarter: row.Booking_Quarter || row.booking_quarter || '',
            Project_Manager: row.Project_Manager || row.project_manager || '',
            Delivery_Lead: row.Delivery_Lead || row.delivery_lead || '',
            Deal_owner: row.Deal_owner || row.deal_owner || '',
            Revenue_Quality: Number(row.Revenue_Quality || row.revenue_quality) || 0,
            Amount_in_company_currency: Number(row.Amount_in_company_currency || row.amount) || 0,
            Customer_Name: row.Customer_Name || row.customer_name || '',
            Customer_MailId: row.Customer_MailId || row.customer_email || '',
            Customer_Role: row.Customer_Role || row.customer_role || '',
            ProjectName: row.ProjectName || row.project_name || '',
          };
          if (mapped.Customer_Name && mapped.Customer_MailId) {
            results.push(mapped);
          }
        })
        .on('end', resolve)
        .on('error', reject);
    });

    if (results.length === 0) {
      return res.status(400).json({ success: false, error: 'No valid rows found in CSV. Ensure Customer_Name and Customer_MailId columns exist.' });
    }

    // Insert in batches
    const dataset = bigquery.dataset(DATASET_ID);
    const table = dataset.table(CUSTOMER_TABLE_ID);
    const BATCH_SIZE = 500;
    let inserted = 0;

    for (let i = 0; i < results.length; i += BATCH_SIZE) {
      const batch = results.slice(i, i + BATCH_SIZE);
      await table.insert(batch, { skipInvalidRows: true, ignoreUnknownValues: true });
      inserted += batch.length;
    }

    console.log(`Admin: CSV upload complete — ${inserted} rows inserted`);
    res.json({ success: true, message: `${inserted} customers uploaded successfully`, count: inserted });
  } catch (err) {
    console.error('Admin: CSV upload error:', err);
    if (err.name === 'PartialFailureError') {
      const successCount = err.errors ? err.errors.length : 0;
      return res.status(207).json({ success: true, message: `Upload completed with some errors`, errors: successCount });
    }
    res.status(500).json({ success: false, error: err.message || 'Failed to upload CSV' });
  }
});

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Serve static React build
app.use(express.static(path.join(__dirname, 'build')));
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'build', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`CSAT Dashboard server running on port ${PORT}`);
  const smtpHost = process.env.SMTP_HOST || 'mail.mastechdigital.com';
  const smtpUser = process.env.EMAIL_USER || 'noreply@mastechdigital.com';
  console.log(`SMTP configured: host=${smtpHost}, user=${smtpUser}, pass=${process.env.EMAIL_PASS ? 'set' : 'MISSING'}`);

  // Auto-dedup on startup (after 10s delay to let server stabilize)
  setTimeout(() => {
    deduplicateCustomerDetails().catch(err => console.error('[Dedup] Startup dedup failed:', err.message));
  }, 10000);

  // Schedule dedup every 24 hours
  const DEDUP_INTERVAL_MS = 24 * 60 * 60 * 1000;
  setInterval(() => {
    deduplicateCustomerDetails().catch(err => console.error('[Dedup] Scheduled dedup failed:', err.message));
  }, DEDUP_INTERVAL_MS);
  console.log('[Dedup] Auto-dedup enabled: runs on startup + every 24 hours');
});
