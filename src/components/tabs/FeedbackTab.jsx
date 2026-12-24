import React, { useState, useEffect, useCallback } from 'react';
import { Send, RefreshCw, CheckCircle2, Clock, Sparkles, X, Download, Flag, AlertTriangle } from 'lucide-react';
import { Button } from '../ui/button';
import { Badge } from '../ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { Label } from '../ui/label';
import { Input } from '../ui/input';
import { Checkbox } from '../ui/checkbox';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../ui/tabs';
import { ScrollArea } from '../ui/scroll-area';
import { cn, getEmails } from '../../lib/utils';
import { toast } from 'sonner';

const SURVEY_QUESTIONS = {
  'General': [
    { id: 1, category: 'Overall Satisfaction', text: "How would you rate your overall satisfaction with Mastech Digital's engagement?", type: 'rating', scale: '1-5' },
    { id: 2, category: 'Business Alignment', text: 'How well does our engagement align with your business objectives and priorities?', type: 'rating', scale: '1-5' },
    { id: 3, category: 'Delivery Excellence', text: "How would you rate the team's quality of work, timeliness in meeting commitments, and proactive risk communication?", type: 'rating', scale: '1-5' },
    { id: 4, category: 'Technical Capability', text: "How would you rate your confidence in the team's technical skills and ability to address problems efficiently and effectively?", type: 'rating', scale: '1-5' },
    { id: 5, category: 'Future-Ready Thinking', text: 'To what extent has our team proactively brought ideas around AI, automation, or emerging technologies that could add value to your business?', type: 'rating', scale: '1-5' },
    { id: 6, category: 'Open Feedback', text: "What's the one thing we should keep doing, and the one thing we should change?", type: 'text', scale: 'text' },
  ],
  'CXO/CTO': [
    { id: 1, category: 'Strategic Value', text: 'Beyond delivery execution, how would you rate the strategic value Mastech Digital brings to your organization — are we a vendor executing tasks or a partner shaping outcomes?', type: 'rating', scale: '1-5' },
    { id: 2, category: 'Thought Leadership', text: 'How would you rate Mastech Digital\'s ability to bring forward new ideas, industry perspectives, and thought leadership that challenge your thinking or open new possibilities?', type: 'rating', scale: '1-5' },
    { id: 3, category: 'AI & Automation Readiness', text: 'How confident are you in Mastech Digital\'s capability to help you navigate your AI, automation, and digital transformation journey — today and over the next 2–3 years?', type: 'rating', scale: '1-5' },
    { id: 4, category: 'Future-Ready Talent', text: 'To what extent does Mastech Digital provide talent that is not just technically competent but future-ready — skilled in modern technologies, adaptable, and proactive in driving innovation?', type: 'rating', scale: '1-5' },
    { id: 5, category: 'Delivery Model Effectiveness', text: 'How effective is our operating model (governance, resourcing, escalation, communication) in driving real business outcomes — not just project completion?', type: 'rating', scale: '1-5' },
    { id: 6, category: 'Scalability Confidence', text: 'How confident are you in our ability to scale this engagement — whether that\'s expanding scope, absorbing complexity, or supporting new business areas?', type: 'rating', scale: '1-5' },
    { id: 7, category: 'Executive Engagement', text: 'How satisfied are you with the quality and frequency of engagement from Mastech Digital\'s leadership? Do you feel you have the right level of executive attention?', type: 'rating', scale: '1-5' },
    { id: 8, category: 'Partnership Continuity', text: 'How likely are you to expand or deepen this partnership for future strategic initiatives?', type: 'rating', scale: '1-10' },
    { id: 9, category: 'NPS (Executive)', text: 'How likely are you to recommend Mastech Digital to a fellow CXO or board member?', type: 'nps', scale: '0-10' },
    { id: 10, category: 'Unlock Question', text: 'What is the single most important thing Mastech Digital could do to earn a larger share of your technology and talent strategy?', type: 'text', scale: 'text' },
  ],
};

function authHeaders(extra = {}) {
  const token = localStorage.getItem('csat_token');
  return { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}`, ...extra };
}

function StarRating({ score }) {
  const rounded = Math.round(Number(score));
  return (
    <div className="flex gap-0.5">
      {[1, 2, 3, 4, 5].map(s => (
        <svg
          key={s}
          className={cn(
            "w-3.5 h-3.5",
            s <= rounded ? "text-amber-400 fill-amber-400" : "text-muted-foreground"
          )}
          viewBox="0 0 20 20"
          fill="currentColor"
        >
          <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
        </svg>
      ))}
    </div>
  );
}

export function FeedbackTab() {
  const [surveysSent, setSurveysSent] = useState([]);
  const [surveysReceived, setSurveysReceived] = useState([]);
  const [loading, setLoading] = useState(true);
  const [subTab, setSubTab] = useState('received');
  const [showSendModal, setShowSendModal] = useState(false);

  // Send Survey modal state
  const [allRows, setAllRows] = useState([]);
  const [modalStep, setModalStep] = useState(1);
  const [modalLoading, setModalLoading] = useState(false);
  const [verticals, setVerticals] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [projectNames, setProjectNames] = useState([]);
  const [selectedVertical, setSelectedVertical] = useState('all');
  const [selectedAccount, setSelectedAccount] = useState('all');
  const [selectedProject, setSelectedProject] = useState('');
  const [quarter, setQuarter] = useState('Q1-2026');
  const [surveyType, setSurveyType] = useState('Common (Dev,Support)');
  const [projectCustomers, setProjectCustomers] = useState([]);
  const [selectedCustomers, setSelectedCustomers] = useState(new Set());
  const [sending, setSending] = useState(false);
  const [sendResults, setSendResults] = useState(null);
  const [ccEmails, setCcEmails] = useState(''); // Feature 1: CC Emails - empty by default
  const [allSurveysSent, setAllSurveysSent] = useState([]); // Feature 6: Duplicate flag

  // Download date range filter
  const [downloadStartDate, setDownloadStartDate] = useState('');
  const [downloadEndDate, setDownloadEndDate] = useState('');

  const loadFeedback = useCallback(async () => {
    setLoading(true);
    try {
      const [sentRes, recvRes] = await Promise.all([
        fetch('/api/surveys-sent', { headers: authHeaders() }),
        fetch('/api/surveys-received', { headers: authHeaders() }),
      ]);
      const sentData = await sentRes.json();
      const recvData = await recvRes.json();
      if (sentData.success) setSurveysSent(sentData.data);
      if (recvData.success) setSurveysReceived(recvData.data);
    } catch (e) {
      console.error(e);
      toast.error('Failed to load feedback');
    }
    setLoading(false);
  }, []);

  useEffect(() => { loadFeedback(); }, [loadFeedback]);

  // Load projects for modal
  const openSendModal = async () => {
    setShowSendModal(true);
    setModalStep(1);
    setSendResults(null);
    setSelectedVertical('');
    setSelectedAccount('');
    setSelectedProject('');
    setSurveyType('Common (Dev,Support)');
    setQuarter('Q1-2026');
    setProjectCustomers([]);
    setSelectedCustomers(new Set());
    setCcEmails(''); // Feature 1: Reset CC emails to empty
    setModalLoading(true);
    try {
      // Fetch projects
      const res = await fetch('/api/projects', { headers: authHeaders() });
      const data = await res.json();
      if (data.success) {
        const projects = [...new Set(data.data.map(r => r.project).filter(Boolean))].sort();
        const verticals = [...new Set(data.data.map(r => r.vertical).filter(Boolean))].sort();
        const accounts = [...new Set(data.data.map(r => r.account).filter(Boolean))].sort();
        setAllRows(data.data);
        setVerticals(verticals);
        setAccounts(accounts);
        setProjectNames(projects);
      } else {
        toast.error(data.message || 'Failed to load projects');
      }

      // Feature 6: Fetch surveys-sent for duplicate flag
      try {
        const surveyRes = await fetch('/api/surveys-sent', { headers: authHeaders() });
        if (surveyRes.ok) {
          const surveyData = await surveyRes.json();
          setAllSurveysSent(surveyData.surveys || surveyData || []);
        }
      } catch (e) {
        console.warn('Failed to load surveys-sent:', e);
      }
    } catch (e) {
      console.error('Modal load error:', e);
      toast.error('Error loading modal');
    }
    setModalLoading(false);
  };

  // Cascade filters in modal
  useEffect(() => {
    if (!showSendModal) return;
    let rows = allRows;
    if (selectedVertical && selectedVertical !== 'all') rows = rows.filter(r => r.vertical === selectedVertical);
    setAccounts([...new Set(rows.map(r => r.account).filter(Boolean))].sort());
    setSelectedAccount('all');
    setSelectedProject('');
    setProjectCustomers([]);
    setSelectedCustomers(new Set());
  }, [selectedVertical, showSendModal, allRows]);

  useEffect(() => {
    if (!showSendModal) return;
    let rows = allRows;
    if (selectedVertical && selectedVertical !== 'all') rows = rows.filter(r => r.vertical === selectedVertical);
    if (selectedAccount && selectedAccount !== 'all') rows = rows.filter(r => r.account === selectedAccount);
    setProjectNames([...new Set(rows.map(r => r.project).filter(Boolean))].sort());
    setSelectedProject('');
    setProjectCustomers([]);
    setSelectedCustomers(new Set());
  }, [selectedAccount, selectedVertical, showSendModal, allRows]);

  useEffect(() => {
    if (!showSendModal || !selectedProject) {
      setProjectCustomers([]);
      setSelectedCustomers(new Set());
      return;
    }

    // Expand customers: each (name, email) pair gets its own row
    const expandedCustomers = [];
    let expandedIdx = 0;

    allRows
      .filter(r => r.project === selectedProject && (r.customer?.trim() || r.email?.trim()))
      .forEach((r) => {
        const emails = r.emails || [r.email].filter(Boolean);
        const names = r.customer_names || [r.customer?.trim() || r.email || ''];
        const roles = r.customer_roles || [r.customer_role || ''];

        // If there's only one email, keep the structure as is
        if (emails.length <= 1) {
          expandedCustomers.push({
            id: expandedIdx,
            name: names[0] || r.customer?.trim() || r.email || `Contact ${expandedIdx + 1}`,
            designation: roles[0] || '',
            email: emails[0] || '',
            emails: [emails[0]].filter(Boolean),
            vertical: r.vertical,
            account: r.account,
            _originalData: r,
            _uid: `${names[0]}_${emails[0]}`
          });
          expandedIdx++;
        } else {
          // Multiple emails: create one entry per email
          emails.forEach((email, emailIdx) => {
            expandedCustomers.push({
              id: expandedIdx,
              name: names[emailIdx] || names[0] || r.customer?.trim() || `Contact ${expandedIdx + 1}`,
              designation: roles[emailIdx] || roles[0] || '',
              email: email || '',
              emails: [email].filter(Boolean),
              vertical: r.vertical,
              account: r.account,
              _originalData: r,
              _uid: `${names[emailIdx] || names[0]}_${email}`
            });
            expandedIdx++;
          });
        }
      });

    setProjectCustomers(expandedCustomers);
    setSelectedCustomers(new Set(expandedCustomers.map((_, i) => i)));
  }, [selectedProject, showSendModal, allRows]);

  const handleSendSurvey = async () => {
    if (selectedCustomers.size === 0) {
      toast.error('No customers selected. Please go back and select customers.');
      return;
    }

    setSending(true);
    setSendResults(null);
    const results = [];

    for (const idx of Array.from(selectedCustomers).sort()) {
      const c = projectCustomers[idx];
      if (!c) {
        console.error(`Customer at index ${idx} not found`);
        continue;
      }

      try {
        // Get all email addresses for this customer (supports multiple emails)
        const customerEmails = getEmails(c);
        const primaryEmail = customerEmails[0] || c.email || '';

        if (!primaryEmail) {
          results.push({ name: c.name, email: 'N/A', success: false, error: 'No email address found' });
          continue;
        }

        const res = await fetch('/api/send-survey', {
          method: 'POST',
          headers: authHeaders(),
          body: JSON.stringify({
            customerName: c.name,
            customerEmail: primaryEmail,  // Send to primary email
            customerRole: c.designation,
            projectName: selectedProject,
            vertical: c.vertical || (selectedVertical !== 'all' ? selectedVertical : ''),
            account: c.account || (selectedAccount !== 'all' ? selectedAccount : ''),
            surveyType,
            quarter,
            feedbackId: Date.now() + idx,
            // Feature 1: CC Emails (parsed into array)
            ccEmails: ccEmails.split(',').map(e => e.trim()).filter(e => e !== ''),
          }),
        });
        const data = await res.json();
        results.push({ name: c.name, email: primaryEmail, success: data.success, error: data.error });
      } catch (e) {
        const email = getEmails(c)[0] || c.email || 'N/A';
        results.push({ name: c.name, email, success: false, error: e.message });
      }
    }
    setSendResults(results);
    setSending(false);
    loadFeedback();
  };

  const computeAvgScore = (row) => {
    // Match Analytics tab calculation exactly:
    // - General/COMMON surveys: Q1-Q8 average (Q9 is NPS 0-10, exclude it)
    // - CXO surveys: Q1-Q7 average (Q8 is 0-10 scale, exclude it)
    const isCXO = row.surveyType && row.surveyType.toUpperCase().includes('CXO');

    const scores = isCXO
      ? [row.csatq1, row.csatq2, row.csatq3, row.csatq4, row.csatq5, row.csatq6, row.csatq7]
      : [row.csatq1, row.csatq2, row.csatq3, row.csatq4, row.csatq5, row.csatq6, row.csatq7, row.csatq8];

    // Filter out null/empty and ensure values are within 1-5 range (satisfaction scale)
    const nums = scores
      .map(v => Number(v))
      .filter(n => n > 0 && n <= 5);

    if (nums.length === 0) return 0;
    return (nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(2);
  };

  const handleDownload = async (tab) => {
    try {
      const endpoint = tab === 'received' ? '/api/download/responses' : '/api/download/surveys-sent';
      const token = localStorage.getItem('csat_token');

      // Build query string with date range
      const params = new URLSearchParams();
      if (downloadStartDate) params.set('startDate', downloadStartDate);
      if (downloadEndDate) params.set('endDate', downloadEndDate);
      const queryString = params.toString();
      const url = queryString ? `${endpoint}?${queryString}` : endpoint;

      const response = await fetch(url, {
        headers: { 'Authorization': `Bearer ${token}` }
      });

      if (!response.ok) {
        throw new Error(`Download failed with status ${response.status}`);
      }

      const blob = await response.blob();
      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl;

      // Generate filename with date range if provided
      const dateLabel = downloadStartDate && downloadEndDate
        ? `_${downloadStartDate}_to_${downloadEndDate}`
        : `_${new Date().toISOString().split('T')[0]}`;
      link.download = tab === 'received'
        ? `CSAT_Responses${dateLabel}.xlsx`
        : `CSAT_Surveys_Sent${dateLabel}.xlsx`;

      document.body.appendChild(link);
      link.click();
      window.URL.revokeObjectURL(downloadUrl);
      document.body.removeChild(link);
      toast.success('Download started');
    } catch (err) {
      console.error('Download error:', err);
      toast.error('Failed to download file. Please try again.');
    }
  };

  // Feature 6: Helper functions for duplicate survey flag
  const buildSurveyLookup = () => {
    const keySet = new Set();
    const detailMap = new Map();

    // Defensive check: ensure allSurveysSent is an array
    if (!Array.isArray(allSurveysSent)) {
      return { keySet, detailMap };
    }

    allSurveysSent.forEach(survey => {
      if (!survey) return; // skip null/undefined entries

      const projectName = (survey.project_name || survey.projectName || '').toLowerCase().trim();
      const customerName = (survey.client_name || survey.customerName || '').toLowerCase().trim();

      // Skip if we don't have both project and customer names
      if (!projectName || !customerName) return;

      const quarter = survey.quarter || '';
      const date = survey.submitted_at || survey.sent_date || survey.created_at || '';
      const surveyType = survey.survey_type || '';

      const key = `${projectName}::${customerName}`;
      keySet.add(key);

      if (!detailMap.has(key) || date > (detailMap.get(key).date || '')) {
        detailMap.set(key, { quarter, date, surveyType });
      }
    });

    return { keySet, detailMap };
  };

  const { keySet: sentSurveyKeys, detailMap: sentSurveyDetails } = buildSurveyLookup();

  const isProjectFlagged = (projectName) => {
    if (!projectName || !sentSurveyKeys) return false;
    const prefix = projectName.toLowerCase().trim() + '::';
    for (const key of sentSurveyKeys) {
      if (key.startsWith(prefix)) return true;
    }
    return false;
  };

  const isCustomerFlaggedForProject = (projectName, customerName) => {
    if (!projectName || !customerName || !sentSurveyKeys) return false;
    const key = `${projectName.toLowerCase().trim()}::${customerName.toLowerCase().trim()}`;
    return sentSurveyKeys.has(key);
  };

  const getCustomerSurveyDetail = (projectName, customerName) => {
    if (!projectName || !customerName || !sentSurveyDetails) return null;
    const key = `${projectName.toLowerCase().trim()}::${customerName.toLowerCase().trim()}`;
    return sentSurveyDetails.get(key) || null;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="animate-spin h-8 w-8 border-2 border-primary border-t-transparent rounded-full"></div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full overflow-auto">
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-border">
        <div>
          <h1 className="text-lg font-bold">Feedback Management</h1>
          <p className="text-xs text-muted-foreground mt-0.5">{surveysSent.length} sent · {surveysReceived.length} responses</p>
        </div>
        <div className="flex items-center gap-3">
          <Button onClick={openSendModal} className="gap-2">
            <Send className="h-4 w-4" />
            Send Survey
          </Button>
          <Button onClick={loadFeedback} variant="outline" size="icon" className="h-9 w-9">
            <RefreshCw className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Sub-tabs with Download button */}
      <Tabs value={subTab} onValueChange={setSubTab} className="mt-4 px-6">
        <div className="flex items-center justify-between mb-4">
          <TabsList className="grid w-[400px] grid-cols-2">
            <TabsTrigger value="received">Responses Received</TabsTrigger>
            <TabsTrigger value="sent">Surveys Sent</TabsTrigger>
          </TabsList>
          <div className="flex items-center gap-2">
            {/* Date range filters */}
            <input
              type="date"
              value={downloadStartDate}
              onChange={(e) => setDownloadStartDate(e.target.value)}
              className="h-9 px-2 text-xs border border-border rounded-md bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
              title="Start date (optional)"
            />
            <span className="text-xs text-muted-foreground">to</span>
            <input
              type="date"
              value={downloadEndDate}
              onChange={(e) => setDownloadEndDate(e.target.value)}
              className="h-9 px-2 text-xs border border-border rounded-md bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
              title="End date (optional)"
            />
            <Button
              onClick={() => handleDownload(subTab)}
              disabled={loading || (subTab === 'received' ? surveysReceived.length === 0 : surveysSent.length === 0)}
              variant="outline"
              size="sm"
              className="flex items-center gap-2"
              title={subTab === 'received' ? 'Download Responses as Excel' : 'Download Surveys Sent as Excel'}
            >
              <Download className="h-4 w-4" />
              <span>Download</span>
            </Button>
          </div>
        </div>

        {/* Responses Received */}
        <TabsContent value="received" className="space-y-3 mt-4">
          {surveysReceived.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground text-sm">
              No survey responses received yet
            </div>
          ) : (
            surveysReceived.map((fb, idx) => {
              const avgScore = computeAvgScore(fb);
              return (
                <Card key={fb.feedbackId || idx} className="hover:border-border/80 transition-colors">
                  <CardContent className="flex items-center justify-between p-5">
                    <div className="flex items-center gap-4">
                      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-green-500/15">
                        <CheckCircle2 className="h-5 w-5 text-green-500" />
                      </div>
                      <div>
                        <p className="text-sm font-medium">{fb.projectName || 'Unknown Project'}</p>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {fb.respondent || 'Anonymous'}
                          {fb.intendedCustomer && fb.intendedCustomer !== fb.respondent && (
                            <span className="text-amber-600 ml-1">
                              (Intended for: {fb.intendedCustomer})
                            </span>
                          )}
                          <span className="ml-2">·</span> {fb.surveyType || ''}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <StarRating score={avgScore} />
                      <p className="text-xs text-muted-foreground mt-1">{fb.ReceivedAt || ''}</p>
                      <p className="text-lg font-bold text-primary mt-1">{avgScore}</p>
                    </div>
                  </CardContent>
                </Card>
              );
            })
          )}
        </TabsContent>

        {/* Surveys Sent */}
        <TabsContent value="sent" className="space-y-3 mt-4">
          {surveysSent.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground text-sm">
              No surveys sent yet
            </div>
          ) : (
            surveysSent.map((fb, idx) => (
              <Card key={fb.feedbackId || idx} className="hover:border-border/80 transition-colors">
                <CardContent className="flex items-center justify-between p-5">
                  <div className="flex items-center gap-4">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/15">
                      <Clock className="h-5 w-5 text-amber-500" />
                    </div>
                    <div>
                      <p className="text-sm font-medium">{fb.ProjectName || 'Unknown Project'}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {fb.Customer_Name || ''} · {fb.SurveyType || ''}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <Badge variant="outline" className="border-green-500/30 text-green-500 text-xs mb-1">
                      Sent
                    </Badge>
                    <p className="text-xs text-muted-foreground">{fb.SubmittedAt || ''}</p>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>
      </Tabs>

      {/* Send Survey Modal */}
      <Dialog open={showSendModal} onOpenChange={setShowSendModal}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto flex flex-col p-0">
          <div className="shrink-0 px-6 pt-6 pb-2 border-b border-border">
            <DialogHeader>
              <DialogTitle>Send CSAT Survey</DialogTitle>
              <DialogDescription>Step {modalStep} of 3</DialogDescription>
            </DialogHeader>

            {/* Progress indicator */}
            <div className="flex items-center justify-center gap-2 py-2 mt-3">
            {[1, 2, 3].map(i => (
              <div
                key={i}
                className={cn(
                  "flex h-7 w-7 items-center justify-center rounded-full text-xs font-medium transition-all",
                  i <= modalStep ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
                )}
              >
                {i}
              </div>
            ))}
            </div>
          </div>

          {/* Modal Content */}
          <ScrollArea className="flex-1 px-6 min-h-0 overflow-y-auto">
            {modalLoading ? (
              <div className="flex items-center justify-center py-12">
                <div className="animate-spin h-6 w-6 border-2 border-primary border-t-transparent rounded-full"></div>
              </div>
            ) : modalStep === 1 ? (
              <div className="space-y-4 px-6 pb-6">
                <h4 className="text-sm font-medium">Select Project & Customers</h4>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label className="text-xs mb-1.5 block">Vertical</Label>
                    <Select value={selectedVertical} onValueChange={setSelectedVertical}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="max-h-60 overflow-y-auto">
                        <SelectItem value="all">All Verticals</SelectItem>
                        {verticals.map(v => (
                          <SelectItem key={v} value={v}>{v}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className="text-xs mb-1.5 block">Account</Label>
                    <Select value={selectedAccount} onValueChange={setSelectedAccount}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="max-h-60 overflow-y-auto">
                        <SelectItem value="all">All Accounts</SelectItem>
                        {accounts.map(a => (
                          <SelectItem key={a} value={a}>{a}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label className="text-xs mb-1.5 block">Project</Label>
                    <Select value={selectedProject} onValueChange={setSelectedProject}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select Project..." />
                      </SelectTrigger>
                      <SelectContent className="max-h-60 overflow-y-auto">
                        {projectNames.map(p => (
                          <SelectItem key={p} value={p}>
                            <span className="flex items-center gap-2">
                              {p}
                              {isProjectFlagged(p) && '  🚩'}
                            </span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className="text-xs mb-1.5 block">Quarter</Label>
                    <Select value={quarter} onValueChange={setQuarter}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="max-h-60 overflow-y-auto">
                        <SelectItem value="Q1-2026">Q1-2026</SelectItem>
                        <SelectItem value="Q2-2026">Q2-2026</SelectItem>
                        <SelectItem value="Q3-2026">Q3-2026</SelectItem>
                        <SelectItem value="Q4-2026">Q4-2026</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                {selectedProject && (
                  <div>
                    {/* Feature 6: Warning if all customers already flagged */}
                    {projectCustomers.length > 0 && projectCustomers.every(c => isCustomerFlaggedForProject(selectedProject, c.name)) && (
                      <div className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 mb-3">
                        <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0" />
                        <p className="text-xs text-amber-600 dark:text-amber-400">
                          All customers for this project have already received surveys. Sending again may be redundant.
                        </p>
                      </div>
                    )}

                    {projectCustomers.length > 0 ? (
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <Label className="text-xs">
                            Customers ({selectedCustomers.size} of {projectCustomers.length} selected)
                          </Label>
                          <Button
                            variant="link"
                            size="sm"
                            className="h-auto p-0 text-xs"
                            onClick={() => {
                              if (selectedCustomers.size === projectCustomers.length)
                                setSelectedCustomers(new Set());
                              else
                                setSelectedCustomers(new Set(projectCustomers.map((_, i) => i)));
                            }}
                          >
                            {selectedCustomers.size === projectCustomers.length
                              ? 'Deselect All'
                              : 'Select All'}
                          </Button>
                        </div>
                        <div className="border border-border rounded-lg overflow-y-auto max-h-48">
                          {projectCustomers.map((c, idx) => {
                            const flagged = isCustomerFlaggedForProject(selectedProject, c.name);
                            const flagDetail = flagged ? getCustomerSurveyDetail(selectedProject, c.name) : null;

                            return (
                              <label
                                key={idx}
                                className={cn(
                                  "flex items-center gap-3 px-3 py-2 cursor-pointer border-b border-border/30 last:border-0",
                                  flagged ? "bg-amber-500/5 hover:bg-amber-500/10" : "hover:bg-muted/50"
                                )}
                              >
                                <Checkbox
                                  checked={selectedCustomers.has(idx)}
                                  onCheckedChange={() => {
                                    const newSet = new Set(selectedCustomers);
                                    if (newSet.has(idx)) {
                                      newSet.delete(idx);
                                    } else {
                                      newSet.add(idx);
                                    }
                                    setSelectedCustomers(newSet);
                                  }}
                                />
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-2">
                                    <span className="text-sm text-foreground">{c.name}</span>
                                    {flagged && (
                                      <span className="text-[10px] text-amber-500 font-medium flex items-center gap-1">
                                        <Flag className="h-3 w-3" />
                                        Sent{flagDetail?.quarter ? ` ${flagDetail.quarter}` : ""}
                                      </span>
                                    )}
                                  </div>
                                </div>
                                <div className="text-right shrink-0 space-y-0.5">
                                  {getEmails(c).map((email, idx) => (
                                    <p key={idx} className="text-xs text-muted-foreground">{email}</p>
                                  ))}
                                </div>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      <div className="bg-muted/50 border border-border rounded-lg p-4 text-sm text-muted-foreground">
                        <p>No customers found for this project.</p>
                        <p className="text-xs mt-2">Please select a different project.</p>
                      </div>
                    )}
                  </div>
                )}

                {/* CC Emails field - Feature 1 */}
                <div className="space-y-2 mt-4">
                  <Label htmlFor="cc-emails" className="text-xs font-medium">
                    CC Emails
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    Add email addresses to CC on the survey. Separate multiple emails with commas.
                  </p>
                  <Input
                    id="cc-emails"
                    type="text"
                    placeholder="e.g. manager@company.com, lead@company.com"
                    value={ccEmails}
                    onChange={(e) => setCcEmails(e.target.value)}
                    className="w-full"
                  />
                </div>
              </div>
            ) : modalStep === 2 ? (
              <div className="space-y-4 px-6 pb-6">
                <h4 className="text-sm font-medium">Select Survey Type</h4>
                <div className="grid grid-cols-2 gap-4">
                  {Object.keys(SURVEY_QUESTIONS).map(type => (
                    <button
                      key={type}
                      onClick={() => setSurveyType(type)}
                      className={cn(
                        "p-5 rounded-lg border-2 text-left transition-all",
                        surveyType === type
                          ? "border-primary bg-primary/10"
                          : "border-border bg-muted/30 hover:border-border/50"
                      )}
                    >
                      <div
                        className={cn(
                          "text-sm font-medium",
                          surveyType === type ? "text-primary" : "text-foreground"
                        )}
                      >
                        {type}
                      </div>
                      <div className="text-xs text-muted-foreground mt-1">
                        {SURVEY_QUESTIONS[type].length} questions
                      </div>
                    </button>
                  ))}
                </div>
                <div>
                  <Label className="text-xs mb-2 block">Questions Preview</Label>
                  <div className="bg-muted/50 rounded-lg p-3 max-h-48 overflow-auto space-y-2">
                    {SURVEY_QUESTIONS[surveyType]?.map((q, i) => (
                      <div key={q.id} className="flex items-start gap-2">
                        <span className="text-xs text-primary font-medium w-6 flex-shrink-0">
                          Q{i + 1}
                        </span>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs text-muted-foreground">{q.text}</p>
                        </div>
                        <Badge variant="outline" className={cn(
                          "shrink-0 text-[10px] whitespace-nowrap",
                          q.type === 'nps' ? "text-green-600 border-green-500/30 bg-green-500/10" :
                          q.type === 'text' ? "text-blue-600 border-blue-500/30 bg-blue-500/10" :
                          q.scale === '1-10' ? "text-purple-600 border-purple-500/30 bg-purple-500/10" :
                          "text-amber-600 border-amber-500/30 bg-amber-500/10"
                        )}>
                          {q.type === 'nps' ? 'NPS 0-10' :
                           q.type === 'text' ? 'Text' :
                           q.scale === '1-10' ? 'Rating 1-10' :
                           'Rating 1-5'}
                        </Badge>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-4 px-6 pb-6">
                {sendResults ? (
                  <div className="space-y-2">
                    <h4 className="text-sm font-medium">Results</h4>
                    {sendResults.map((r, idx) => (
                      <div
                        key={idx}
                        className={cn(
                          "flex items-center gap-3 px-4 py-2.5 rounded-lg border",
                          r.success
                            ? "bg-green-500/10 border-green-500/20"
                            : "bg-red-500/10 border-red-500/20"
                        )}
                      >
                        <span
                          className={cn(
                            "text-sm font-medium",
                            r.success ? "text-green-600" : "text-red-600"
                          )}
                        >
                          {r.success ? '✓' : '✗'}
                        </span>
                        <span className="text-sm text-foreground">{r.name}</span>
                        <span className="text-xs text-muted-foreground">{r.email}</span>
                        {!r.success && r.error && (
                          <span className="text-xs text-red-600 ml-auto">{r.error}</span>
                        )}
                      </div>
                    ))}
                    <p className="text-xs text-muted-foreground pt-2 border-t border-border/30">
                      {sendResults.filter(r => r.success).length} of {sendResults.length} surveys sent successfully
                    </p>
                  </div>
                ) : (
                  <div>
                    <h4 className="text-sm font-medium mb-4">Review & Send</h4>
                    {selectedCustomers.size === 0 ? (
                      <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-4 text-red-600 text-sm">
                        <p className="font-medium">⚠️ No customers selected!</p>
                        <p className="text-xs mt-1">Please go back and select at least one customer.</p>
                      </div>
                    ) : (
                      <div className="bg-muted/50 rounded-lg p-5 space-y-3">
                        <div className="grid grid-cols-2 gap-4 text-sm">
                          <div>
                            <p className="text-muted-foreground text-xs">Project</p>
                            <p className="text-foreground">{selectedProject}</p>
                          </div>
                          <div>
                            <p className="text-muted-foreground text-xs">Survey Type</p>
                            <p className="text-foreground">{surveyType}</p>
                          </div>
                          <div>
                            <p className="text-muted-foreground text-xs">Quarter</p>
                            <p className="text-foreground">{quarter}</p>
                          </div>
                          <div>
                            <p className="text-muted-foreground text-xs">Recipients</p>
                            <p className="text-foreground">
                              {selectedCustomers.size} customer{selectedCustomers.size !== 1 ? 's' : ''}
                            </p>
                          </div>
                        </div>
                        <div className="border-t border-border/50 pt-3">
                          <p className="text-xs text-muted-foreground mb-2">Sending to:</p>
                          <div className="space-y-1 max-h-32 overflow-auto">
                            {Array.from(selectedCustomers)
                              .sort()
                              .map(idx => {
                                const c = projectCustomers[idx];
                                if (!c) return null;
                                const emails = getEmails(c);
                                return (
                                  <div key={idx} className="text-xs text-muted-foreground space-y-0.5">
                                    <div className="font-medium">{c.name}</div>
                                    {emails.map((email, eidx) => (
                                      <div key={eidx} className="ml-2 text-muted-foreground/80">
                                        {email}
                                      </div>
                                    ))}
                                  </div>
                                );
                              })}
                          </div>
                        </div>

                        {/* CC Emails display in Step 3 - Feature 1 */}
                        <div className="border-t border-border/50 pt-3 mt-3">
                          <p className="text-xs text-muted-foreground mb-1">CC</p>
                          <p className="text-xs text-foreground">{ccEmails || 'None'}</p>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </ScrollArea>

          {/* Modal Footer */}
          <DialogFooter className="shrink-0 border-t border-border px-6 py-4">
            <Button
              variant="ghost"
              onClick={() => {
                if (modalStep > 1 && !sendResults) {
                  setModalStep(s => s - 1);
                } else {
                  setShowSendModal(false);
                }
              }}
            >
              {modalStep > 1 && !sendResults ? 'Back' : 'Close'}
            </Button>
            {modalStep < 3 ? (
              <Button
                onClick={() => {
                  if (modalStep === 1) {
                    if (!selectedProject) {
                      toast.error('Please select a project first');
                      return;
                    }
                    if (selectedCustomers.size === 0 && projectCustomers.length > 0) {
                      setSelectedCustomers(new Set(projectCustomers.map((_, i) => i)));
                      return;
                    }
                    if (selectedCustomers.size === 0) {
                      toast.error('No customers found for this project. Please select a different project.');
                      return;
                    }
                  }
                  setModalStep(modalStep + 1);
                }}
              >
                {modalStep === 1 ? 'Continue to Survey Type' : 'Continue to Review'}
              </Button>
            ) : !sendResults ? (
              <Button
                onClick={handleSendSurvey}
                disabled={sending || selectedCustomers.size === 0}
                className="gap-2 bg-green-600 hover:bg-green-700"
              >
                {sending ? (
                  <>
                    <div className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full"></div>
                    Sending...
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4" />
                    Send Survey
                  </>
                )}
              </Button>
            ) : (
              <Button onClick={() => setShowSendModal(false)}>Done</Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
