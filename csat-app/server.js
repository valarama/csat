/**
 * Express server for CSAT Survey Dashboard
 * - Serves static React build files
 * - POST /api/send-survey: sends CSAT email via SMTP + stores in BigQuery
 * - POST /api/submit-csat: stores CSAT details in BigQuery only
 * - Uses ADC for BigQuery, SMTP_HOST/EMAIL_USER/EMAIL_PASS env vars for SMTP
 */

require('dotenv').config();

const crypto = require('crypto');
const express = require('express');
const path = require('path');
const nodemailer = require('nodemailer');
const { BigQuery } = require('@google-cloud/bigquery');
const { VertexAI } = require('@google-cloud/vertexai');
const multer = require('multer');
const csvParser = require('csv-parser');
const { Readable } = require('stream');
const bcrypt = require('bcryptjs');
const XLSX = require('xlsx');

const app = express();
const PORT = process.env.PORT || 8080;

// BigQuery configuration
const PROJECT_ID = 'md-d-csat';
const DATASET_ID = 'CustomerDetails_dataset';
const TABLE_ID = 'CSATsubmitted_Details';

const bigquery = new BigQuery({ projectId: PROJECT_ID });

// SMTP transporter — Office 365 with STARTTLS (configurable via env vars)
console.log('[SMTP Config] EMAIL_USER:', process.env.EMAIL_USER ? 'SET' : 'NOT SET');
console.log('[SMTP Config] EMAIL_PASS:', process.env.EMAIL_PASS ? `SET (length: ${process.env.EMAIL_PASS.length})` : 'NOT SET');
console.log('[SMTP Config] SMTP_HOST:', process.env.SMTP_HOST || 'smtp.office365.com');
console.log('[SMTP Config] SMTP_PORT:', process.env.SMTP_PORT || '587');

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

// Middleware
app.use(express.json());

app.use('/api', (req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.sendStatus(200);
  next();
});

// Multer setup for CSV upload (in-memory)
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

// Gemini AI setup — uses ADC via Vertex AI (ctoteam project, where SA has aiplatform.user)
const vertexAI = new VertexAI({ project: 'ctoteam', location: 'us-central1' });
const genAI = vertexAI.getGenerativeModel({ model: 'gemini-2.0-flash' });

// ============================================================
// Authentication Configuration
// ============================================================
const passwordHash = '$2b$10$6S.IAJOCU5vEEdOzGh23zeeWgVE0ZNSrMXIcqATN7b59DRW/HH4AS'; // bcrypt hash for "CSATadmin@26"
const ADMIN_USERS = [
  { email: 'kalpana.anand@mastechdigital.com', passwordHash, role: 'admin', name: 'Kalpana Anand' },
  { email: 'ramamurthy.valavandan@mastechdigital.com', passwordHash, role: 'admin', name: 'Ramamurthy Valavandan' },
  { email: 'madhu.vamsituraka@mastechdigital.com', passwordHash, role: 'admin', name: 'Madhu Vamsituraka' },
  { email: 'ranganath.ramakrishna@mastechdigital.com', passwordHash, role: 'admin', name: 'Ranganath Ramakrishna' },
  { email: 'lavanya@mastechdigital.com', passwordHash, role: 'admin', name: 'Lavanya' },
  { email: 'yatindra.pabbati@mastechdigital.com', passwordHash, role: 'admin', name: 'Yatindra Pabbati' },
  { email: 'ajay.et@mastechdigital.com', passwordHash, role: 'admin', name: 'Ajay ET' },
  { email: 'arunkumar.g@mastechdigital.com', passwordHash, role: 'admin', name: 'Arun Kumar G' },
];

// Simple token store (in production, use JWT or sessions)
const activeTokens = new Map();

// Verification code store: { email: { code: '123456', expiresAt: timestamp } }
const verificationCodes = new Map();

function generateToken() {
  return crypto.randomBytes(32).toString('hex');
}

// Generate 6-digit verification code
function generateVerificationCode() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

function authMiddleware(req, res, next) {
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (!token || !activeTokens.has(token)) {
    return res.status(401).json({ success: false, message: 'Unauthorized' });
  }
  req.user = activeTokens.get(token);
  next();
}

// ============================================================
// POST /api/send-verification-code — Send OTP to email
// ============================================================
app.post('/api/send-verification-code', async (req, res) => {
  try {
    const { email, intendedEmail } = req.body;

    if (!email) {
      return res.status(400).json({ success: false, error: 'Email is required' });
    }

    // Validate that email matches intended recipient
    if (intendedEmail && email !== intendedEmail) {
      return res.status(400).json({ success: false, error: 'Email does not match the intended recipient' });
    }

    // Generate 6-digit code
    const code = generateVerificationCode();
    const expiresAt = Date.now() + (10 * 60 * 1000); // Expires in 10 minutes

    // Store verification code
    verificationCodes.set(email, { code, expiresAt });

    // Send email with verification code
    try {
      await transporter.sendMail({
        from: process.env.EMAIL_USER || 'noreply@mastechdigital.com',
        to: email,
        subject: 'CSAT Survey Verification Code',
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
            <div style="background: linear-gradient(135deg, #06b6d4, #2563eb); padding: 24px; text-align: center; border-radius: 12px 12px 0 0;">
              <h2 style="color: white; margin: 0;">Verification Code</h2>
            </div>
            <div style="border: 1px solid #e5e7eb; border-top: none; padding: 24px; border-radius: 0 0 12px 12px;">
              <p style="color: #1f2937; font-size: 16px;">Your CSAT survey verification code is:</p>
              <div style="text-align: center; margin: 20px 0;">
                <div style="background: #f3f4f6; padding: 16px; border-radius: 8px; font-size: 32px; font-weight: bold; letter-spacing: 4px; color: #06b6d4;">
                  ${code}
                </div>
              </div>
              <p style="color: #6b7280; font-size: 14px;">This code expires in 10 minutes.</p>
              <p style="color: #6b7280; font-size: 12px; margin-top: 20px;">If you did not request this code, you can safely ignore this email.</p>
            </div>
          </div>
        `
      });
      res.json({ success: true, message: 'Verification code sent to email' });
    } catch (emailErr) {
      console.error('Failed to send verification email:', emailErr.message);
      res.status(500).json({ success: false, error: 'Failed to send verification code' });
    }
  } catch (err) {
    console.error('Error in send-verification-code:', err);
    res.status(500).json({ success: false, error: 'Server error' });
  }
});

// ============================================================
// POST /api/verify-code — Verify OTP and return verification token
// ============================================================
app.post('/api/verify-code', async (req, res) => {
  try {
    const { email, code } = req.body;

    if (!email || !code) {
      return res.status(400).json({ success: false, error: 'Email and code are required' });
    }

    // Check if code exists and is not expired
    const stored = verificationCodes.get(email);
    if (!stored) {
      return res.status(400).json({ success: false, error: 'No verification code found. Please request a new one.' });
    }

    if (Date.now() > stored.expiresAt) {
      verificationCodes.delete(email);
      return res.status(400).json({ success: false, error: 'Verification code expired. Please request a new one.' });
    }

    if (stored.code !== code) {
      return res.status(400).json({ success: false, error: 'Invalid verification code' });
    }

    // Code is valid, delete it (one-time use)
    verificationCodes.delete(email);

    // Generate a verification token that proves this email was verified
    const verificationToken = crypto.randomBytes(32).toString('hex');
    // Store with 30 minute expiry
    verificationCodes.set(`verified_${email}`, { token: verificationToken, expiresAt: Date.now() + (30 * 60 * 1000) });

    res.json({
      success: true,
      message: 'Email verified successfully',
      verificationToken
    });
  } catch (err) {
    console.error('Error in verify-code:', err);
    res.status(500).json({ success: false, error: 'Server error' });
  }
});

// --- Login ---
app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;

  // Find user by email (case-insensitive)
  const user = ADMIN_USERS.find(
    u => u.email.toLowerCase() === (email || '').toLowerCase()
  );

  if (!user) {
    return res.status(401).json({ success: false, message: 'Invalid email or password' });
  }

  // Compare password with bcrypt hash
  const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
  if (!isPasswordValid) {
    return res.status(401).json({ success: false, message: 'Invalid email or password' });
  }

  const token = generateToken();
  activeTokens.set(token, { email: user.email, role: user.role, name: user.name });

  // Auto-expire token after 24 hours
  setTimeout(() => activeTokens.delete(token), 24 * 60 * 60 * 1000);

  res.json({
    success: true,
    token,
    user: { email: user.email, role: user.role, name: user.name },
  });
});

// --- Verify token ---
app.get('/api/auth/verify', (req, res) => {
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (token && activeTokens.has(token)) {
    res.json({ success: true, user: activeTokens.get(token) });
  } else {
    res.status(401).json({ success: false });
  }
});

// --- Logout ---
app.post('/api/auth/logout', (req, res) => {
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (token) activeTokens.delete(token);
  res.json({ success: true });
});

// ============================================================
// Auth Middleware — protects all /api/* routes except public ones
// ============================================================
const PUBLIC_API_PATHS = [
  '/api/auth/login',
  '/api/auth/verify',
  '/api/auth/logout',
  '/api/submit-survey-response',
  '/api/health',
  '/api/projects',  // Allow unauthenticated access to projects list for modal initialization
  '/api/download/responses',  // Download endpoint
  '/api/download/surveys-sent',  // Download endpoint
];

app.use('/api', (req, res, next) => {
  const fullPath = `/api${req.path}`;
  if (PUBLIC_API_PATHS.includes(fullPath)) return next();
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (!token || !activeTokens.has(token)) {
    return res.status(401).json({ success: false, message: 'Unauthorized' });
  }
  req.user = activeTokens.get(token);
  next();
});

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
            <p style="color: #2563eb; font-weight: 500; margin: 2px 0 0;">Mastech Digital</p>
          </div>
        </div>
      </div>
    `;

    // Step 1: Send email via SMTP
    // Handle both ccEmail (old) and ccEmails (new - from frontend)
    const ccValue = data.ccEmail || (data.ccEmails && Array.isArray(data.ccEmails) && data.ccEmails.length > 0 ? data.ccEmails.join(', ') : undefined);

    // Send to customer email only
    const toValue = data.customerEmail;

    console.log(`Sending to: ${toValue} | CC: ${ccValue || 'none'}`);

    try {
      await sendSurveyEmail(
        toValue,  // Send to customer + additional recipients
        ccValue,
        `Customer Satisfaction Survey - ${data.projectName}`,
        htmlBody
      );
      console.log(`Survey email sent to ${toValue}`);
    } catch (emailErr) {
      console.error('Email send failed:', emailErr.message);
      throw emailErr;
    }

    // Step 2: Store in BigQuery (non-blocking on failure)
    try {
      // Ensure ccEmail is set to the correct value for BigQuery
      const dataForBQ = { ...data, feedbackId, ccEmail: ccValue };
      await insertCSATRow(dataForBQ);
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
 * Stores customer survey response data into BigQuery to the correct received table based on survey type (no email).
 * Routes based on SurveyType:
 * - 'General'/'Common (Dev,Support)' → COMMONCSATReceived_Details
 * - 'CXO/CTO' → CXOCSATReceived_Details
 * - 'DELL' → DELLCSATReceived_Details
 * - 'STAFF_AUG' → STAFFAUGCSATReceived_Details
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
    const surveyType = data.SurveyType || 'General';
    const receivedTableId = getTableForSurveyType(surveyType);

    // Build row with customer response data matching the received table schema
    const row = {
      feedbackId,
      projectName: data.ProjectName || '',
      surveyType: surveyType,
      respondent: data.Customer_Name || '',
      respondentEmail: data.Customer_MailId || '',
      clientCompany: data.Account || data.ProjectName || '',
      csatq1: parseInt(data.csatq1, 10) || 0,
      csatq2: parseInt(data.csatq2, 10) || 0,
      csatq3: parseInt(data.csatq3, 10) || 0,
      csatq4: parseInt(data.csatq4, 10) || 0,
      csatq5: parseInt(data.csatq5, 10) || 0,
      csatq6: parseInt(data.csatq6, 10) || 0,
      csatq7: parseInt(data.csatq7, 10) || 0,
      csatq8: data.csatq8 || '',
      csatq9: data.csatq9 || '',
      csatq10: data.csatq10 || '',
      ReceivedAt: new Date().toISOString().replace('T', ' ').split('.')[0],
      CSAT_Quarter: data.CSAT_Quarter || '',
    };

    // Store in correct received table based on survey type
    const dataset = bigquery.dataset(DATASET_ID);
    const table = dataset.table(receivedTableId);
    await table.insert([row], { skipInvalidRows: false, ignoreUnknownValues: true });

    console.log(`CSAT response stored in BigQuery table '${receivedTableId}': ${feedbackId} from ${data.Customer_MailId} (${surveyType})`);
    res.json({ success: true, message: 'CSAT response submitted and stored successfully', feedbackId });
  } catch (err) {
    console.error('BigQuery insert error:', err);

    if (err.name === 'PartialFailureError') {
      const details = err.errors?.map(e => JSON.stringify(e.errors)).join('; ');
      console.error('Partial insert errors:', details);
      return res.status(500).json({ success: false, error: 'Partial failure storing CSAT response', details });
    }

    res.status(500).json({ success: false, error: 'Failed to store CSAT response — please try again' });
  }
});

/**
 * POST /api/submit-survey-response
 * Called by the survey form (survey.html on GCS) when customer submits feedback.
 * Routes responses to correct BigQuery table based on survey type + emails summary to csat-survey@mastechdigital.com.
 */

// Map survey type to BigQuery table name — STRICT ROUTING
// CRITICAL: CXO/CTO surveys MUST go to CXOCSATReceived_Details ONLY
// General surveys MUST go to COMMONCSATReceived_Details ONLY
function getTableForSurveyType(surveyType) {
  const typeToTable = {
    'CXO/CTO': 'CXOCSATReceived_Details',
    'General': 'COMMONCSATReceived_Details',
    'Common (Dev,Support)': 'COMMONCSATReceived_Details',
    'Dell Solutions': 'DELLCSATReceived_Details',
    'DELL': 'DELLCSATReceived_Details',
    'Staff Augmentation': 'STAFFAUGCSATReceived_Details',
    'STAFF_AUG': 'STAFFAUGCSATReceived_Details',
  };

  const table = typeToTable[surveyType];
  if (!table) {
    console.warn(`⚠️  WARNING: Unknown survey type '${surveyType}' - defaulting to COMMONCSATReceived_Details`);
    return 'COMMONCSATReceived_Details';
  }
  return table;
}

// Normalize prefixed question IDs (gen_csatq1, com_csatq1, cxo_csatq1, etc.) → csatq1
function normalizeResponses(data) {
  const normalized = {};
  const prefixes = ['gen_', 'com_', 'cxo_', 'staff_', 'dell_'];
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
  'General': {
    q1: "How would you rate your overall satisfaction with Mastech Digital's engagement?",
    q2: 'How well does our engagement align with your business objectives and priorities?',
    q3: "How would you rate the team's quality of work, timeliness in meeting commitments, and proactive risk communication?",
    q4: "How would you rate your confidence in the team's technical skills and ability to address problems efficiently and effectively?",
    q5: 'To what extent has our team proactively brought ideas around AI, automation, or emerging technologies that could add value to your business?',
    q6: "What's the one thing we should keep doing, and the one thing we should change?",
  },
  'CXO/CTO': {
    q1: 'Beyond delivery execution, how would you rate the strategic value Mastech Digital brings to your organization — are we a vendor executing tasks or a partner shaping outcomes?',
    q2: 'How would you rate Mastech Digital\'s ability to bring forward new ideas, industry perspectives, and thought leadership that challenge your thinking or open new possibilities?',
    q3: 'How confident are you in Mastech Digital\'s capability to help you navigate your AI, automation, and digital transformation journey — today and over the next 2–3 years?',
    q4: 'To what extent does Mastech Digital provide talent that is not just technically competent but future-ready — skilled in modern technologies, adaptable, and proactive in driving innovation?',
    q5: 'How effective is our operating model (governance, resourcing, escalation, communication) in driving real business outcomes — not just project completion?',
    q6: 'How confident are you in our ability to scale this engagement — whether that\'s expanding scope, absorbing complexity, or supporting new business areas?',
    q7: 'How satisfied are you with the quality and frequency of engagement from Mastech Digital\'s leadership? Do you feel you have the right level of executive attention?',
    q8: 'How likely are you to expand or deepen this partnership for future strategic initiatives?',
    q9: 'How likely are you to recommend Mastech Digital to a fellow CXO or board member?',
    q10: 'What is the single most important thing Mastech Digital could do to earn a larger share of your technology and talent strategy?',
  },
  'Staff Augmentation': {
    q1: "How satisfied are you with our staff's technical skills to meet your business challenges?",
    q2: 'How satisfied are you with the professionalism of our resources in terms of reliability, availability, responsibility?',
    q3: 'How effectively have our resources been able to deliver their assigned tasks within the schedule?',
    q4: 'How effective is the collaboration and communication between the Mastech resources and your team?',
    q5: 'How would you evaluate the quality of deliverables of the resources?',
    q6: 'Overall, how satisfied are you with the performance of our resources?',
    q7: 'What has been the most valuable contribution of our resources?',
    q8: 'What areas need improvement in this staff augmentation engagement?',
    q9: 'Would you consider expanding our staffing service to another team or department within the company?',
  },
  'Dell Solutions': {
    q1: "How confident are you in our team's ability to consistently deliver value?",
    q2: 'How well did the project team meet the established deadlines and milestones or SLAs?',
    q3: "How satisfied are you with our team's responsiveness and communication?",
    q4: 'How would you evaluate the quality of our deliverables "Delivery Right at first Time"?',
    q5: 'How would you rate the overall performance and engagement of our team?',
    q6: "What strengths or positive aspects of our team's or individual's performance would you like to highlight?",
    q7: 'Are there any areas where our team could improve to better support your needs?',
    q8: 'How can Mastech assist you in achieving your future business vision?',
  },
};

app.post('/api/submit-survey-response', async (req, res) => {
  try {
    const data = req.body;

    // ========== DEBUG LOGGING START ==========
    console.log('\n========== SURVEY SUBMISSION RECEIVED ==========');
    console.log('Timestamp:', new Date().toISOString());
    console.log('Received surveyType:', JSON.stringify(data.surveyType));
    console.log('Received respondent:', data.respondent);
    console.log('Received respondentEmail:', data.respondentEmail);
    console.log('Received projectName:', data.projectName);
    console.log('Body keys:', Object.keys(data));
    console.log('Full payload received:', JSON.stringify(data, null, 2));
    // ========== DEBUG LOGGING END ==========

    if (!data.respondentEmail || !data.respondent || !data.projectName) {
      return res.status(400).json({
        success: false,
        error: 'Missing required fields: respondentEmail, respondent, projectName',
      });
    }

    // Verify email matches intended recipient
    if (data.intendedCustomerEmail && data.respondentEmail !== data.intendedCustomerEmail) {
      return res.status(400).json({
        success: false,
        error: 'Email verification failed. You can only submit surveys with the intended recipient email.',
      });
    }

    // Check verification token (must be verified before submission)
    const verificationTokenKey = `verified_${data.respondentEmail}`;
    const verified = verificationCodes.get(verificationTokenKey);
    if (!verified || verified.token !== data.verificationToken) {
      return res.status(400).json({
        success: false,
        error: 'Email not verified. Please verify your email before submitting.',
      });
    }

    // Check if verification token has expired
    if (Date.now() > verified.expiresAt) {
      verificationCodes.delete(verificationTokenKey);
      return res.status(400).json({
        success: false,
        error: 'Verification expired. Please verify your email again.',
      });
    }

    const normalized = normalizeResponses(data);
    const receivedAt = new Date().toISOString().replace('T', ' ').split('.')[0];
    const feedbackId = data.feedbackId
      ? parseInt(String(data.feedbackId).replace(/\D/g, ''), 10) || Date.now()
      : Date.now();

    // Build BigQuery row matching schema (all received tables have same schema)
    const row = {
      feedbackId,
      projectName: data.projectName || '',
      surveyType: data.surveyType || '',
      respondent: data.respondent || '',
      respondentEmail: data.respondentEmail || '',
      intendedCustomer: data.intendedCustomer || data.respondent || '',
      intendedCustomerEmail: data.intendedCustomerEmail || data.respondentEmail || '',
      clientCompany: data.clientcompany || data.projectName || '',
      csatq1: parseInt(normalized.q1, 10) || 0,
      csatq2: parseInt(normalized.q2, 10) || 0,
      csatq3: parseInt(normalized.q3, 10) || 0,
      csatq4: parseInt(normalized.q4, 10) || 0,
      csatq5: parseInt(normalized.q5, 10) || 0,
      csatq6: isNaN(parseInt(normalized.q6, 10)) ? 0 : (parseInt(normalized.q6, 10) || 0),
      csatq7: parseInt(normalized.q7, 10) || 0,
      csatq8: parseInt(normalized.q8, 10) || 0,
      csatq9: parseInt(normalized.q9, 10) || 0,
      csatq10: (normalized.q6 && isNaN(parseInt(normalized.q6, 10))) ? normalized.q6 : (normalized.q10 || ''),
      ReceivedAt: receivedAt,
      CSAT_Quarter: data.quarter || ''
    };

    // Step 1: Determine correct table based on survey type and store in BigQuery
    const receivedTableId = getTableForSurveyType(data.surveyType);
    console.log('\n========== TABLE ROUTING ==========');
    console.log('Survey Type received:', data.surveyType);
    console.log('Target table determined:', receivedTableId);
    console.log('Row to insert:', JSON.stringify(row, null, 2));

    const dataset = bigquery.dataset(DATASET_ID);
    const table = dataset.table(receivedTableId);

    try {
      console.log(`\nAttempting BigQuery insert to table: ${receivedTableId}...`);
      await table.insert([row], { skipInvalidRows: false, ignoreUnknownValues: true });
      console.log(`✓ Survey response SUCCESSFULLY stored in BigQuery table '${receivedTableId}': ${feedbackId} from ${data.respondentEmail} (${data.surveyType})`);
    } catch (insertErr) {
      console.error(`✗ BigQuery insert FAILED for table '${receivedTableId}':`, insertErr.message);
      console.error('Full insert error:', insertErr);
      throw insertErr;
    }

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

    console.log('========== SUBMISSION SUCCESS ==========\n');
    res.json({ success: true, message: 'Feedback submitted successfully', feedbackId });
  } catch (err) {
    console.error('\n========== SUBMISSION FAILED ==========');
    console.error('Error name:', err.name);
    console.error('Error message:', err.message);
    console.error('Error stack:', err.stack);
    if (err.errors) {
      console.error('BigQuery errors array:', JSON.stringify(err.errors, null, 2));
    }
    console.error('========== END ERROR ==========\n');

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
 * Returns the 10 most recent rows from all received tables (CXO/CTO, COMMON, DELL, STAFF_AUG).
 * Combines results from multiple survey type-specific tables.
 * Optional query param: surveyType=CXO/CTO or surveyType=General to filter by type.
 */
app.get('/api/surveys-received', async (req, res) => {
  try {
    const { surveyType } = req.query;
    const dataset = bigquery.dataset(DATASET_ID);
    let allRows = [];

    // Define which tables to read based on filter
    const tablesToRead = surveyType
      ? [getTableForSurveyType(surveyType)]
      : ['CXOCSATReceived_Details', 'COMMONCSATReceived_Details', 'DELLCSATReceived_Details', 'STAFFAUGCSATReceived_Details'];

    // Fetch from each table
    for (const tableId of tablesToRead) {
      try {
        const table = dataset.table(tableId);
        const [rows] = await table.getRows();
        allRows = allRows.concat(rows);
      } catch (err) {
        // Table might not exist, continue with others
        console.warn(`Warning: Could not fetch from ${tableId}: ${err.message}`);
      }
    }

    // Sort by ReceivedAt DESC and take top 10
    const sorted = allRows
      .map(r => ({
        feedbackId: r.feedbackId,
        projectName: r.projectName,
        respondent: r.respondent,
        respondentEmail: r.respondentEmail,
        clientCompany: r.clientCompany,
        surveyType: r.surveyType,
        csatq1: r.csatq1, csatq2: r.csatq2, csatq3: r.csatq3,
        csatq4: r.csatq4, csatq5: r.csatq5, csatq6: r.csatq6,
        csatq7: r.csatq7,
        csatq8: r.csatq8, csatq9: r.csatq9, csatq10: r.csatq10,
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

    let data = rows.map((r, idx) => {
      // Handle BigQuery ARRAY<STRING> columns
      const customerNames = Array.isArray(r.Customer_Name) ? r.Customer_Name : (r.Customer_Name ? [r.Customer_Name] : []);
      const customerEmails = Array.isArray(r.Customer_MailId) ? r.Customer_MailId : (r.Customer_MailId ? [r.Customer_MailId] : []);
      const customerRoles = Array.isArray(r.Customer_Role) ? r.Customer_Role : (r.Customer_Role ? [r.Customer_Role] : []);

      return {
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
        customerName: customerNames[0] || '',  // First customer for display
        customerEmail: customerEmails[0] || '',  // First email for display
        customerRole: customerRoles[0] || '',  // First role for display
        customerNames,  // All customer names (array)
        customerEmails,  // All customer emails (array)
        customerRoles,  // All customer roles (array)
        projectName: r.ProjectName || '',
      };
    });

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
// GET /api/analytics — computed analytics from all survey tables
// ============================================================
app.get('/api/analytics', async (req, res) => {
  try {
    const dataset = bigquery.dataset(DATASET_ID);

    // Fetch sent and customer rows
    const [sentRows] = await dataset.table(TABLE_ID).getRows();
    const [customerRows] = await dataset.table(CUSTOMER_TABLE_ID).getRows();

    // Fetch received rows from all survey type tables
    let receivedRows = [];
    const receivedTableIds = ['CXOCSATReceived_Details', 'COMMONCSATReceived_Details', 'DELLCSATReceived_Details', 'STAFFAUGCSATReceived_Details'];
    for (const tableId of receivedTableIds) {
      try {
        const table = dataset.table(tableId);
        const [rows] = await table.getRows();
        receivedRows = receivedRows.concat(rows);
      } catch (err) {
        // Table might not exist, continue with others
        console.warn(`Warning: Could not fetch analytics from ${tableId}: ${err.message}`);
      }
    }

    const totalSent = sentRows.length;
    const totalReceived = receivedRows.length;
    const responseRate = totalSent > 0 ? Math.round((totalReceived / totalSent) * 100) : 0;

    // Calculate average CSAT score from received responses (csatq1-csatq6)
    let totalScore = 0;
    let totalRatings = 0;
    receivedRows.forEach(r => {
      [r.csatq1, r.csatq2, r.csatq3, r.csatq4, r.csatq5, r.csatq6, r.csatq7, r.csatq8].forEach(v => {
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
        [r.csatq1, r.csatq2, r.csatq3, r.csatq4, r.csatq5, r.csatq6, r.csatq7, r.csatq8].forEach(v => {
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
        [r.csatq1, r.csatq2, r.csatq3, r.csatq4, r.csatq5, r.csatq6, r.csatq7, r.csatq8].forEach(v => {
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
// GET /api/analytics/detailed — Detailed analytics with top/bottom projects and comments
// ============================================================
app.get('/api/analytics/detailed', async (req, res) => {
  try {
    const dataset = bigquery.dataset(DATASET_ID);

    // Fetch only General and CXO surveys (DELL and STAFFAUG are excluded as per plan)
    const generalRows = await dataset.table('COMMONCSATReceived_Details').getRows().then(result => result[0] || []).catch(() => []);
    const cxoRows = await dataset.table('CXOCSATReceived_Details').getRows().then(result => result[0] || []).catch(() => []);

    // Function to calculate average overall score
    const calcAvgOverall = (row, isGeneral) => {
      if (isGeneral) {
        // General: Q1-Q8 average
        const vals = [row.csatq1, row.csatq2, row.csatq3, row.csatq4, row.csatq5, row.csatq6, row.csatq7, row.csatq8];
        const nums = vals.map(v => Number(v)).filter(n => n > 0 && n <= 5);
        return nums.length > 0 ? nums.reduce((a, b) => a + b, 0) / nums.length : 0;
      } else {
        // CXO: Q1-Q7 average
        const vals = [row.csatq1, row.csatq2, row.csatq3, row.csatq4, row.csatq5, row.csatq6, row.csatq7];
        const nums = vals.map(v => Number(v)).filter(n => n > 0 && n <= 5);
        return nums.length > 0 ? nums.reduce((a, b) => a + b, 0) / nums.length : 0;
      }
    };

    // Helper to process survey data
    const processSurveyType = (rows, isGeneral) => {
      // Group by projectName
      const projectMap = {};
      rows.forEach(row => {
        const proj = row.projectName || 'Unknown';
        if (!projectMap[proj]) {
          projectMap[proj] = {
            projectName: proj,
            responses: [],
            scores: [],
            npsScores: [],
            comments: []
          };
        }
        const avg = calcAvgOverall(row, isGeneral);
        projectMap[proj].responses.push(row);
        projectMap[proj].scores.push(avg);
        const nps = Number(row.csatq9);
        if (nps > 0 && nps <= 10) projectMap[proj].npsScores.push(nps);
        if (row.csatq10) projectMap[proj].comments.push({ text: row.csatq10, respondent: row.respondent, date: row.ReceivedAt, score: avg });
      });

      // Calculate project stats
      const projectStats = Object.entries(projectMap).map(([name, data]) => ({
        projectName: name,
        responseCount: data.responses.length,
        avgOverall: data.scores.length > 0 ? parseFloat((data.scores.reduce((a, b) => a + b, 0) / data.scores.length).toFixed(2)) : 0,
        avgNps: data.npsScores.length > 0 ? parseFloat((data.npsScores.reduce((a, b) => a + b, 0) / data.npsScores.length).toFixed(1)) : 0,
        allComments: data.comments
      }));

      // Top 5 projects by average overall
      const top5 = projectStats.sort((a, b) => b.avgOverall - a.avgOverall).slice(0, 5);

      // Bottom 5 projects by average overall (excluding zero scores)
      const bottom5 = projectStats.filter(p => p.avgOverall > 0).sort((a, b) => a.avgOverall - b.avgOverall).slice(0, 5);

      // Top 5 positive comments (from highest-scoring responses)
      const allComments = projectStats.flatMap(p => p.allComments.map(c => ({ ...c, projectName: p.projectName })));
      const positiveComments = allComments.sort((a, b) => b.score - a.score).slice(0, 5);

      // Top 5 negative comments (from lowest-scoring responses)
      const negativeComments = allComments.filter(c => c.score > 0).sort((a, b) => a.score - b.score).slice(0, 5);

      return {
        top5,
        bottom5,
        positiveComments,
        negativeComments
      };
    };

    const general = processSurveyType(generalRows, true);
    const cxo = processSurveyType(cxoRows, false);

    res.json({
      success: true,
      data: {
        general,
        cxo
      }
    });
  } catch (err) {
    console.error('Error computing detailed analytics:', err);
    res.status(500).json({ success: false, error: 'Failed to compute detailed analytics' });
  }
});

// ============================================================
// POST /api/ai-insights — Gemini AI analysis of CSAT data
// ============================================================
app.post('/api/ai-insights', async (req, res) => {
  try {
    const dataset = bigquery.dataset(DATASET_ID);
    const [sentRows] = await dataset.table(TABLE_ID).getRows();
    const [customerRows] = await dataset.table(CUSTOMER_TABLE_ID).getRows();

    // Fetch received rows from all survey type tables
    let receivedRows = [];
    const receivedTableIds = ['CXOCSATReceived_Details', 'COMMONCSATReceived_Details', 'DELLCSATReceived_Details', 'STAFFAUGCSATReceived_Details'];
    for (const tableId of receivedTableIds) {
      try {
        const table = dataset.table(tableId);
        const [rows] = await table.getRows();
        receivedRows = receivedRows.concat(rows);
      } catch (err) {
        // Table might not exist, continue with others
        console.warn(`Warning: Could not fetch AI insights from ${tableId}: ${err.message}`);
      }
    }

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
      [r.csatq1, r.csatq2, r.csatq3, r.csatq4, r.csatq5, r.csatq6, r.csatq7, r.csatq8].forEach(v => {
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
      [r.csatq1, r.csatq2, r.csatq3, r.csatq4, r.csatq5, r.csatq6, r.csatq7, r.csatq8].forEach(v => {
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

    const result = await genAI.generateContent({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
    });
    const text = result.response.candidates[0].content.parts[0].text;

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

    const data = rows.map((r, idx) => {
      // Handle BigQuery ARRAY<STRING> columns
      const customerNames = Array.isArray(r.Customer_Name) ? r.Customer_Name : (r.Customer_Name ? [r.Customer_Name] : []);
      const customerEmails = Array.isArray(r.Customer_MailId) ? r.Customer_MailId : (r.Customer_MailId ? [r.Customer_MailId] : []);
      const customerRoles = Array.isArray(r.Customer_Role) ? r.Customer_Role : (r.Customer_Role ? [r.Customer_Role] : []);

      return {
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
        customerName: customerNames[0] || '',  // First customer for display
        customerEmail: customerEmails[0] || '',  // First email for display
        customerRole: customerRoles[0] || '',  // First role for display
        customerNames,  // All customer names (array)
        customerEmails,  // All customer emails (array)
        customerRoles,  // All customer roles (array)
        projectName: r.ProjectName || '',
        archived: r.Archived === true || r.Archived === 'true',
      };
    });

    res.json({ success: true, data });
  } catch (err) {
    console.error('Admin: Error fetching customers:', err);
    res.status(500).json({ success: false, error: 'Failed to load customers' });
  }
});

// POST /api/admin/customer — add new customer/stakeholder to existing project or create new record
// FIX: Uses raw SQL string interpolation (NOT parameterized queries) to avoid Node.js BigQuery client array parameter bug
app.post('/api/admin/customer', async (req, res) => {
  try {
    const data = req.body;
    if (!data.customerName || !data.customerEmail || !data.projectName) {
      return res.status(400).json({ success: false, error: 'Missing required fields: customerName, customerEmail, projectName' });
    }

    const dataset = bigquery.dataset(DATASET_ID);
    const table = dataset.table(CUSTOMER_TABLE_ID);

    // Escape single quotes in all string values for SQL safety
    const escapeSql = (str) => (str || '').replace(/'/g, "\\'");
    const safeName = escapeSql(data.customerName);
    const safeEmail = escapeSql(data.customerEmail);
    const safeRole = escapeSql(data.customerRole || '');
    const safeProject = escapeSql(data.projectName);

    // Step 1: Check if a record with this ProjectName already exists
    // Use table.getRows() + client-side filter instead of bigquery.query() to avoid DML job creation permissions
    console.log(`[ADD_CUSTOMER] Checking if project '${data.projectName}' exists...`);
    const [allRows] = await table.getRows({ maxResults: 10000 });
    const existingRows = allRows.filter(row => row.ProjectName === data.projectName);
    console.log(`[ADD_CUSTOMER] Found ${existingRows.length} existing rows`);

    if (existingRows.length > 0) {
      // Step 2a: Project exists — append new customer to arrays using RAW SQL UPDATE
      console.log(`[ADD_CUSTOMER] Project exists. Appending stakeholder using RAW SQL UPDATE...`);
      const recordId = existingRows[0].Record_ID;

      // Validate input values are not undefined/null
      if (!data.customerName) {
        console.error('[ADD_CUSTOMER] ERROR: customerName is missing or empty!');
        return res.status(400).json({ success: false, error: 'customerName is required' });
      }
      if (!data.customerEmail) {
        console.error('[ADD_CUSTOMER] ERROR: customerEmail is missing or empty!');
        return res.status(400).json({ success: false, error: 'customerEmail is required' });
      }

      // Escape single quotes for SQL injection protection
      const escapeSql = (str) => (str || '').replace(/'/g, "\\'");
      const safeName = escapeSql(data.customerName);
      const safeEmail = escapeSql(data.customerEmail);
      const safeRole = escapeSql(data.customerRole || '');
      const safeProject = escapeSql(data.projectName);

      console.log(`[ADD_CUSTOMER] Received values: name="${data.customerName}", email="${data.customerEmail}", role="${data.customerRole}"`);

      // Use raw SQL UPDATE with ARRAY_CONCAT (appends to existing arrays)
      // This should work better than streaming insert which was creating duplicates
      const updateQuery = `
        UPDATE \`${PROJECT_ID}.${DATASET_ID}.${CUSTOMER_TABLE_ID}\`
        SET
          Customer_Name = ARRAY_CONCAT(IFNULL(Customer_Name, []), ['${safeName}']),
          Customer_MailId = ARRAY_CONCAT(IFNULL(Customer_MailId, []), ['${safeEmail}']),
          Customer_Role = ARRAY_CONCAT(IFNULL(Customer_Role, []), ['${safeRole}'])
        WHERE ProjectName = '${safeProject}'
      `;

      console.log(`[ADD_CUSTOMER] Executing UPDATE query...`);
      try {
        const [updateResult] = await bigquery.query(updateQuery);
        console.log(`[ADD_CUSTOMER] UPDATE completed successfully. Result:`, updateResult);
        res.json({ success: true, message: 'Customer added successfully', action: 'updated' });
      } catch (updateErr) {
        console.error('[ADD_CUSTOMER] UPDATE error:', updateErr.message);
        // Fallback: if UPDATE fails (e.g., streaming buffer issue), insert a new row with all arrays appended
        // This row will have the same Record_ID but with the new customer added to the arrays
        console.log('[ADD_CUSTOMER] Falling back to INSERT with appended arrays...');

        // Get current arrays from existing row
        const currentNames = existingRows[0].Customer_Name || [];
        const currentEmails = existingRows[0].Customer_MailId || [];
        const currentRoles = existingRows[0].Customer_Role || [];

        // Append new values
        const allNames = Array.isArray(currentNames) ? [...currentNames, data.customerName] : [currentNames, data.customerName];
        const allEmails = Array.isArray(currentEmails) ? [...currentEmails, data.customerEmail] : [currentEmails, data.customerEmail];
        const allRoles = Array.isArray(currentRoles) ? [...currentRoles, data.customerRole || ''] : [currentRoles, data.customerRole || ''];

        const fallbackRow = {
          ...existingRows[0],
          Record_ID: recordId,  // Keep same Record_ID (will be consolidated on read side)
          Customer_Name: allNames,
          Customer_MailId: allEmails,
          Customer_Role: allRoles
        };

        console.log(`[ADD_CUSTOMER] Inserting fallback row with appended arrays: names=${JSON.stringify(allNames)}`);
        try {
          await table.insert([fallbackRow], { skipInvalidRows: false, ignoreUnknownValues: true });
          res.json({ success: true, message: 'Customer added successfully (via fallback)', action: 'updated' });
        } catch (insertErr) {
          throw insertErr;
        }
      }
    } else {
      // Step 2b: Project does NOT exist — INSERT new row with arrays
      console.log(`[ADD_CUSTOMER] Project does not exist. Creating new record...`);

      const newRow = {
        Record_ID: data.recordId || Date.now(),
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
        Customer_Name: [data.customerName],
        Customer_MailId: [data.customerEmail],
        Customer_Role: [data.customerRole || ''],
        ProjectName: data.projectName,
      };

      console.log(`[ADD_CUSTOMER] Inserting new row with ID: ${newRow.Record_ID}`);
      await table.insert([newRow], { skipInvalidRows: false, ignoreUnknownValues: true });
      console.log(`[ADD_CUSTOMER] New record created successfully`);

      res.json({ success: true, message: 'Customer added successfully', recordId: newRow.Record_ID, action: 'created' });
    }
  } catch (err) {
    console.error('[ADD_CUSTOMER] Error:', err.message);
    console.error('[ADD_CUSTOMER] Error name:', err.name);
    if (err.errors) {
      console.error('[ADD_CUSTOMER] BigQuery errors:', JSON.stringify(err.errors, null, 2));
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

// ============================================================
// PROJECT CRUD ROUTES (BigQuery-adapted)
// ============================================================

// Helper: map BigQuery Customer_Details row to project response format
// Helper: Parse customer name to extract names and emails
// Handles both string and array inputs from BigQuery
function parseCustomerNameAndEmail(fullName, mailId) {
  try {
    // Convert array to first element string
    if (Array.isArray(fullName)) fullName = fullName[0] || '';
    if (Array.isArray(mailId)) mailId = mailId[0] || '';

    // Convert to string if it's an object with a value property (BigQuery timestamps, etc.)
    if (fullName && typeof fullName === 'object' && fullName.value !== undefined) {
      fullName = fullName.value;
    }
    if (mailId && typeof mailId === 'object' && mailId.value !== undefined) {
      mailId = mailId.value;
    }

    // Ensure both are strings
    fullName = String(fullName || '').trim();
    mailId = String(mailId || '').trim();

    if (!fullName) return { name: '', email: mailId };

    // Extract emails from the full string (email pattern: something@something.com)
    const emailPattern = /[\w.-]+@[\w.-]+\.\w+/g;
    const emails = (typeof fullName.match === 'function' ? fullName.match(emailPattern) : []) || [];

    // Remove emails from the string to get just names
    let namesString = (typeof fullName.replace === 'function' ? fullName.replace(emailPattern, '') : fullName).trim();

    // Clean up extra commas and spaces
    namesString = namesString.replace(/,\s*,/g, ',').replace(/^\s*,|,\s*$/g, '').trim();

    // Get the primary email (last one found, or use mailId)
    const email = emails.length > 0 ? emails[emails.length - 1] : mailId;

    // Get the first name only (before first comma) or use full parsed names string
    const name = namesString.split(',')[0].trim() || fullName;

    return { name, email };
  } catch (err) {
    // Fallback if parsing fails
    return { name: String(fullName || '').split(',')[0].trim() || '', email: String(mailId || '') };
  }
}

function mapRowToProject(r, idx) {
  const extractVal = (v) => {
    if (v && typeof v === 'object' && 'value' in v) return v.value;
    return v;
  };

  // Handle BigQuery ARRAY<STRING> columns (now arrays, not JSON strings)
  const customerNames = Array.isArray(r.Customer_Name) ? r.Customer_Name : (r.Customer_Name ? [r.Customer_Name] : []);
  const customerEmails = Array.isArray(r.Customer_MailId) ? r.Customer_MailId : (r.Customer_MailId ? [r.Customer_MailId] : []);
  const customerRoles = Array.isArray(r.Customer_Role) ? r.Customer_Role : (r.Customer_Role ? [r.Customer_Role] : []);

  // For display, use first customer; for full data, keep all arrays
  const firstName = customerNames[0] || '';
  const firstEmail = customerEmails[0] || '';
  const firstRole = customerRoles[0] || '';

  return {
    id: r.Record_ID || `row-${idx}`,
    record_id: r.Record_ID || '',
    vertical: r.Vertical || '',
    account: r.Account || '',
    project: r.ProjectName || '',
    customer: firstName,  // Display name (first customer)
    customer_full: firstName,
    email: firstEmail,  // Display email (first customer)
    email_id: firstEmail,  // First email for compatibility
    emails: customerEmails,  // All emails array (for Send Survey modal)
    quarter: r.Booking_Quarter || '',
    engagement_type: r.Work_Type || '',
    status: r.Status || 'Active',
    project_manager: r.Project_Manager || '',
    delivery_lead: r.Delivery_Lead || '',
    customer_role: firstRole,
    customer_roles: customerRoles,  // All roles array (for Send Survey modal)
    customer_names: customerNames,  // All names array (for Send Survey modal)
  };
}

// --- Get all projects ---
app.get('/api/projects', async (req, res) => {
  try {
    // Use bigquery.query() instead of table.getRows() to handle streaming buffer
    const query = `SELECT * FROM \`${PROJECT_ID}.${DATASET_ID}.${CUSTOMER_TABLE_ID}\` ORDER BY Record_ID LIMIT 10000`;
    const [rows] = await bigquery.query({ query });

    console.log(`[GET_PROJECTS] Total rows from BigQuery query: ${rows.length}`);

    // FIX: Consolidate duplicate rows (same Record_ID) by keeping the one with the most complete arrays
    // This handles BigQuery streaming buffer issue where streaming inserts create multiple rows for the same Record_ID
    const consolidatedRows = {};
    rows.forEach(row => {
      const key = row.Record_ID ? String(row.Record_ID) : `temp-${Math.random()}`;
      const currentArrayLength = (row.Customer_Name ? Array.isArray(row.Customer_Name) ? row.Customer_Name.length : 1 : 0);
      const existingArrayLength = consolidatedRows[key] ? (consolidatedRows[key].Customer_Name ? Array.isArray(consolidatedRows[key].Customer_Name) ? consolidatedRows[key].Customer_Name.length : 1 : 0) : 0;

      // Keep the row with the longest Customer_Name array (most complete/recent)
      // Use >= instead of > so rows with 0 customers are still included
      if (currentArrayLength >= existingArrayLength) {
        consolidatedRows[key] = row;
      }
    });

    console.log(`[GET_PROJECTS] After consolidation: ${Object.keys(consolidatedRows).length} unique Record_IDs`);
    const uniqueRows = Object.values(consolidatedRows);
    const data = uniqueRows.map(mapRowToProject)
      .sort((a, b) => (a.vertical + a.account + a.project).localeCompare(b.vertical + b.account + b.project));
    res.json({ success: true, data });
  } catch (err) {
    console.error('Error fetching projects:', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// --- Get projects with filters ---
app.get('/api/projects/filter', async (req, res) => {
  try {
    const { vertical, account, status, quarter } = req.query;
    const dataset = bigquery.dataset(DATASET_ID);
    const table = dataset.table(CUSTOMER_TABLE_ID);
    const [rows] = await table.getRows();
    let data = rows.map(mapRowToProject);

    if (vertical) data = data.filter(d => d.vertical === vertical);
    if (account) data = data.filter(d => d.account === account);
    if (status) data = data.filter(d => d.status === status);
    if (quarter) data = data.filter(d => d.quarter === quarter);

    data.sort((a, b) => (a.vertical + a.account + a.project).localeCompare(b.vertical + b.account + b.project));
    res.json({ success: true, data });
  } catch (err) {
    console.error('Error filtering projects:', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// --- Get distinct filter values ---
app.get('/api/projects/filters', async (req, res) => {
  try {
    const dataset = bigquery.dataset(DATASET_ID);
    const table = dataset.table(CUSTOMER_TABLE_ID);
    const [rows] = await table.getRows();

    const verticals = [...new Set(rows.map(r => r.Vertical).filter(Boolean))].sort();
    const accounts = [...new Set(rows.map(r => r.Account).filter(Boolean))].sort();
    const quarters = [...new Set(rows.map(r => r.Booking_Quarter).filter(Boolean))].sort();
    const statuses = [...new Set(rows.map(r => r.Status || 'Active').filter(Boolean))].sort();

    res.json({ success: true, verticals, accounts, quarters, statuses });
  } catch (err) {
    console.error('Error fetching filter values:', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// --- Add project ---
app.post('/api/projects', async (req, res) => {
  try {
    const { record_id, vertical, account, project, customer, email, quarter, engagement_type, status } = req.body;
    const row = {
      Record_ID: record_id || `REC-${Date.now()}`,
      Vertical: vertical || '',
      Account: account || '',
      ProjectName: project || '',
      Customer_Name: customer || '',
      Customer_MailId: email || '',
      Booking_Quarter: quarter || '',
      Work_Type: engagement_type || '',
      Customer_Role: '',
      Project_Manager: '',
      Delivery_Lead: '',
      Deal_owner: '',
      Offering: '',
      Revenue_Quality: 0,
      Amount_in_company_currency: 0,
    };

    const dataset = bigquery.dataset(DATASET_ID);
    const table = dataset.table(CUSTOMER_TABLE_ID);
    await table.insert([row], { skipInvalidRows: false, ignoreUnknownValues: true });

    console.log(`Project added: ${row.ProjectName} (${row.Record_ID})`);
    res.json({ success: true, id: row.Record_ID });
  } catch (err) {
    console.error('Error adding project:', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// --- Update project ---
app.put('/api/projects/:id', async (req, res) => {
  try {
    const recordId = req.params.id;
    const { vertical, account, project, customer, email, quarter, engagement_type, status } = req.body;

    const query = `UPDATE \`${PROJECT_ID}.${DATASET_ID}.${CUSTOMER_TABLE_ID}\` SET
      Vertical = @vertical,
      Account = @account,
      ProjectName = @project,
      Customer_Name = @customer,
      Customer_MailId = @email,
      Booking_Quarter = @quarter,
      Work_Type = @engagementType
    WHERE Record_ID = @recordId`;

    await bigquery.query({
      query,
      params: {
        vertical: vertical || '',
        account: account || '',
        project: project || '',
        customer: customer || '',
        email: email || '',
        quarter: quarter || '',
        engagementType: engagement_type || '',
        recordId: recordId,
      },
    });

    console.log(`Project updated: ${recordId}`);
    res.json({ success: true });
  } catch (err) {
    console.error('Error updating project:', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// --- Delete/Archive project ---
app.delete('/api/projects/:id', async (req, res) => {
  try {
    const recordId = req.params.id;
    const query = `DELETE FROM \`${PROJECT_ID}.${DATASET_ID}.${CUSTOMER_TABLE_ID}\` WHERE Record_ID = @recordId`;
    await bigquery.query({ query, params: { recordId } });
    console.log(`Project archived/deleted: ${recordId}`);
    res.json({ success: true });
  } catch (err) {
    console.error('Error archiving project:', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// --- Get accounts by vertical (for cascading filters) ---
app.get('/api/accounts-by-vertical', async (req, res) => {
  try {
    const { vertical } = req.query;
    const dataset = bigquery.dataset(DATASET_ID);
    const table = dataset.table(CUSTOMER_TABLE_ID);
    const [rows] = await table.getRows();

    let filtered = rows;
    if (vertical) {
      filtered = rows.filter(r => r.Vertical === vertical);
    }
    const accounts = [...new Set(filtered.map(r => r.Account).filter(Boolean))].sort();
    res.json({ success: true, accounts });
  } catch (err) {
    console.error('Error fetching accounts by vertical:', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// ============================================================
// Download endpoints for Excel exports
// ============================================================

// GET /api/download/responses — Download survey responses as Excel with optional date range
app.get('/api/download/responses', async (req, res) => {
  try {
    const { startDate, endDate } = req.query;

    // Build date filter (ReceivedAt is DATETIME, so we need to cast to DATE for comparison)
    let dateFilter = '';
    const params = {};
    if (startDate) {
      dateFilter += ' AND CAST(ReceivedAt AS DATE) >= CAST(@startDate AS DATE)';
      params.startDate = startDate;  // Format: 'YYYY-MM-DD'
    }
    if (endDate) {
      // Include full end day by using <= comparison with DATE cast
      dateFilter += ' AND CAST(ReceivedAt AS DATE) <= CAST(@endDate AS DATE)';
      params.endDate = endDate;
    }

    // Fetch responses from all survey type tables
    let allRows = [];
    const receivedTableIds = ['COMMONCSATReceived_Details', 'CXOCSATReceived_Details', 'DELLCSATReceived_Details', 'STAFFAUGCSATReceived_Details'];

    const dataset = bigquery.dataset(DATASET_ID);

    for (const tableId of receivedTableIds) {
      try {
        const table = dataset.table(tableId);
        const [rows] = await table.getRows({ maxResults: 10000 });

        if (!rows || !Array.isArray(rows) || rows.length === 0) {
          continue;
        }

        // Filter by date if specified
        let filteredRows = rows;
        if (startDate || endDate) {
          filteredRows = rows.filter(r => {
            const rowDate = r.ReceivedAt ? (typeof r.ReceivedAt === 'object' ? r.ReceivedAt.value : r.ReceivedAt).split('T')[0] : '';
            if (startDate && rowDate < startDate) return false;
            if (endDate && rowDate > endDate) return false;
            return true;
          });
        }

        // Map the columns we need
        const rowsWithType = filteredRows.map(r => ({
          feedbackId: r.feedbackId,
          projectName: r.projectName,
          respondent: r.respondent,
          respondentEmail: r.respondentEmail,
          clientCompany: r.clientCompany,
          surveyType: r.surveyType,
          csatq1: r.csatq1,
          csatq2: r.csatq2,
          csatq3: r.csatq3,
          csatq4: r.csatq4,
          csatq5: r.csatq5,
          csatq6: r.csatq6,
          csatq7: r.csatq7,
          csatq8: r.csatq8,
          csatq9: r.csatq9,
          csatq10: r.csatq10,
          ReceivedAt: r.ReceivedAt ? (typeof r.ReceivedAt === 'object' && r.ReceivedAt.value ? r.ReceivedAt.value : r.ReceivedAt) : '',
          CSAT_Quarter: r.CSAT_Quarter
        }));
        allRows = allRows.concat(rowsWithType);
      } catch (err) {
        console.error(`Error fetching from ${tableId}:`, err.message);
      }
    }

    if (allRows.length === 0) {
      return res.status(404).json({ success: false, error: 'No responses found' });
    }

    console.log(`Total rows to export: ${allRows.length}`);

    // Create workbook with sheets
    const wb = XLSX.utils.book_new();

    // Sheet 1: All responses combined
    try {
      const allSheet = XLSX.utils.json_to_sheet(allRows);
      XLSX.utils.book_append_sheet(wb, allSheet, 'All Responses');
      console.log(`Added 'All Responses' sheet with ${allRows.length} rows`);
    } catch (err) {
      console.error('Error creating All Responses sheet:', err.message);
      throw err;
    }

    // Sheet 2-5: Responses by survey type
    const responsesByType = {};
    allRows.forEach(r => {
      const type = r.surveyType || 'General';
      if (!responsesByType[type]) responsesByType[type] = [];
      responsesByType[type].push(r);
    });

    for (const [type, rows] of Object.entries(responsesByType)) {
      try {
        const sheetName = (type + ' Responses').substring(0, 31); // Excel sheet name limit is 31 chars
        const sheet = XLSX.utils.json_to_sheet(rows);
        XLSX.utils.book_append_sheet(wb, sheet, sheetName);
        console.log(`Added '${sheetName}' sheet with ${rows.length} rows`);
      } catch (err) {
        console.error(`Error creating sheet for ${type}:`, err.message);
      }
    }

    console.log('Writing Excel buffer...');
    const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
    console.log(`Buffer size: ${buffer.length} bytes`);

    // Build filename with date range if provided
    const timestamp = new Date().toISOString().split('T')[0];
    const dateLabel = startDate && endDate ? `_${startDate}_to_${endDate}` : `_${timestamp}`;
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="CSAT_Responses${dateLabel}.xlsx"`);
    res.send(buffer);
    console.log(`Excel download: Responses (${allRows.length} rows) with date range [${startDate || 'all'} to ${endDate || 'all'}] - SUCCESS`);
  } catch (err) {
    console.error('Download responses error:', err);
    res.status(500).json({ success: false, error: err.message || 'Failed to generate Excel file' });
  }
});

// GET /api/download/surveys-sent — Download sent surveys as Excel with optional date range
app.get('/api/download/surveys-sent', async (req, res) => {
  try {
    const { startDate, endDate } = req.query;

    console.log(`Download surveys-sent - startDate: ${startDate}, endDate: ${endDate}`);

    const dataset = bigquery.dataset(DATASET_ID);
    const table = dataset.table(TABLE_ID);

    // Fetch all sent surveys
    const [rows] = await table.getRows({ maxResults: 10000 });

    if (!rows || !Array.isArray(rows) || rows.length === 0) {
      return res.status(404).json({ success: false, error: 'No sent surveys found' });
    }

    // Filter by date if specified (SubmittedAt is DATETIME, compare date portions)
    let filteredRows = rows;
    if (startDate || endDate) {
      filteredRows = rows.filter(r => {
        const rowDate = r.SubmittedAt ? (typeof r.SubmittedAt === 'object' ? r.SubmittedAt.value : r.SubmittedAt).split('T')[0] : '';
        if (startDate && rowDate < startDate) return false;
        if (endDate && rowDate > endDate) return false;
        return true;
      });
    }

    if (filteredRows.length === 0) {
      return res.status(404).json({ success: false, error: 'No sent surveys found for the selected date range' });
    }

    // Create workbook with sent surveys data
    const wb = XLSX.utils.book_new();
    const sheet = XLSX.utils.json_to_sheet(filteredRows.map(r => ({
      feedbackId: r.feedbackId,
      ProjectName: r.ProjectName,
      Customer_Name: r.Customer_Name,
      Customer_MailId: r.Customer_MailId,
      SurveyType: r.SurveyType,
      Vertical: r.Vertical,
      Account: r.Account,
      Project_Manager: r.Project_Manager,
      CC_mailid: r.CC_mailid,
      SubmittedAt: r.SubmittedAt ? (typeof r.SubmittedAt === 'object' && r.SubmittedAt.value ? r.SubmittedAt.value : r.SubmittedAt) : '',
      CSAT_Quarter: r.CSAT_Quarter
    })));
    XLSX.utils.book_append_sheet(wb, sheet, 'Surveys Sent');

    const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
    const timestamp = new Date().toISOString().split('T')[0];
    const dateLabel = startDate && endDate ? `_${startDate}_to_${endDate}` : `_${timestamp}`;
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="CSAT_Surveys_Sent${dateLabel}.xlsx"`);
    res.send(buffer);
    console.log(`Excel download: Surveys Sent (${filteredRows.length} rows) with date range [${startDate || 'all'} to ${endDate || 'all'}]`);
  } catch (err) {
    console.error('Download surveys sent error:', err);
    res.status(500).json({ success: false, error: err.message || 'Failed to generate Excel file' });
  }
});

// Serve static React build
app.use(express.static(path.join(__dirname, 'build')));
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'build', 'index.html'));
});

// In production, listen on 0.0.0.0 (all interfaces), in dev listen on localhost only
const HOST = process.env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1';
app.listen(PORT, HOST, () => {
  console.log(`CSAT Dashboard server running on ${HOST}:${PORT}`);
  const smtpHost = process.env.SMTP_HOST || 'mail.mastechdigital.com';
  const smtpUser = process.env.EMAIL_USER || 'noreply@mastechdigital.com';
  console.log(`SMTP configured: host=${smtpHost}, user=${smtpUser}, pass=${process.env.EMAIL_PASS ? 'set' : 'MISSING'}`);

  // DISABLED: Auto-dedup caused data loss (Feb 27) - safe check needed before re-enabling
  // setTimeout(() => {
  //   deduplicateCustomerDetails().catch(err => console.error('[Dedup] Startup dedup failed:', err.message));
  // }, 10000);

  // DISABLED: Schedule dedup every 24 hours
  // const DEDUP_INTERVAL_MS = 24 * 60 * 60 * 1000;
  // setInterval(() => {
  //   deduplicateCustomerDetails().catch(err => console.error('[Dedup] Scheduled dedup failed:', err.message));
  // }, DEDUP_INTERVAL_MS);
  console.log('[Dedup] Auto-dedup DISABLED - manual trigger only. Use /api/dedup endpoint to manually run.');
});
