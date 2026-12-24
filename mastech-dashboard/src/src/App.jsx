import React, { useState, useEffect, useCallback } from 'react';
import { Search, Users, MessageSquare, BarChart3, Send, Plus, Download, TrendingUp, ChevronRight, Star, Mail, Phone, Building2, User, Calendar, Briefcase, X, CheckCircle, AlertCircle, Clock, FileText, ArrowLeft, Edit3, Trash2, Eye, Filter, RefreshCw, Loader2, Save, Lock, Hash, Upload, Settings, Sparkles, Shield } from 'lucide-react';

// API Configuration
const API_CONFIG = {
  // Legacy backend endpoints (customer management, feedback list)
  SUBMIT_SURVEY_URL: 'https://submit-csat-survey-102546343844.asia-south1.run.app',
  GET_FEEDBACK_URL: 'https://submit-csat-survey-102546343844.asia-south1.run.app/getFeedback',
  SURVEY_BASE_URL: 'https://storage.googleapis.com/mastech-csat-survey/survey.html',
  CUSTOMERS_URL: '/api/customers',
  PROJECTS_URL: 'https://submit-csat-survey-102546343844.asia-south1.run.app/projects',
  // New: combined send email + BigQuery store (this dashboard's Express backend)
  SEND_SURVEY_URL: '/api/send-survey',
  SUBMIT_CSAT_URL: '/api/submit-csat',
  SURVEYS_SENT_URL: '/api/surveys-sent',
  SURVEYS_RECEIVED_URL: '/api/surveys-received',
  VERTICALS_URL: '/api/verticals',
  ANALYTICS_URL: '/api/analytics',
  AI_INSIGHTS_URL: '/api/ai-insights',
  ADMIN_CUSTOMERS_URL: '/api/admin/customers',
  ADMIN_CUSTOMER_URL: '/api/admin/customer',
  ADMIN_UPLOAD_URL: '/api/admin/upload',
};

// Generate survey link
const generateSurveyLink = (formData) => {
  const params = new URLSearchParams({
    feedbackId: `FB${Date.now()}`,
    project: formData.projectName || '',
    type: formData.surveyType || 'Common (Dev,Support)',
    quarter: formData.csatQuarter || 'Q1-2026',
    name: formData.customerName || '',
    email: formData.customerEmail || ''
  });
  return `${API_CONFIG.SURVEY_BASE_URL}?${params.toString()}`;
};

// Email template configuration - for text preview only
const emailTemplate = {
  subject: "Customer Satisfaction Survey - Mastech Digital"
};

// Survey questions by type
const surveyQuestions = {
  'Common (Dev,Support)': [
    { id: 'com_csatq1', question: 'How satisfied are you with our solution in meeting your business requirements?', type: 'rating' },
    { id: 'com_csatq2', question: "How confident are you in our team's ability to consistently deliver value?", type: 'rating' },
    { id: 'com_csatq3', question: 'How well did the project team meet the established deadlines and milestones or SLAs?', type: 'rating' },
    { id: 'com_csatq4', question: "How satisfied are you with our team's responsiveness and communication?", type: 'rating' },
    { id: 'com_csatq5', question: 'How would you evaluate the quality of our deliverables with regards to "Delivery Right at First Time"?', type: 'rating' },
    { id: 'com_csatq6', question: 'How would you rate the overall performance and engagement of our team?', type: 'rating' },
    { id: 'com_csatq7', question: "What strengths or positive aspects of our team's or individual's performance would you like to highlight?", type: 'text' },
    { id: 'com_csatq8', question: 'Are there any areas where our team could improve to better support your needs?', type: 'text' },
    { id: 'com_csatq9', question: 'How can Mastech assist you in achieving your future business vision?', type: 'text' },
  ],
  'CXO/CTO': [
    { id: 'cxo_csatq1', question: 'How satisfied are you with the strategic value our team has delivered to your organization?', type: 'rating' },
    { id: 'cxo_csatq2', question: 'How effectively does our partnership support the business goals and transformation initiatives?', type: 'rating' },
    { id: 'cxo_csatq3', question: 'How would you rate the leadership engagement and governance provided by our team?', type: 'rating' },
    { id: 'cxo_csatq4', question: "How confident are you in Mastech's ability to scale and evolve with your future business needs?", type: 'rating' },
    { id: 'cxo_csatq5', question: 'How likely are you to recommend our Services to others?', type: 'rating' },
    { id: 'cxo_csatq6', question: 'What aspects of our engagement or delivery model have most contributed to your business success?', type: 'text' },
    { id: 'cxo_csatq7', question: "Are there any strategic areas where we could better support your organization's vision?", type: 'text' },
    { id: 'cxo_csatq8', question: 'Would you consider Mastech a trusted strategic partner for future initiatives?', type: 'text' },
  ],
  'Staff Augmentation': [
    { id: 'staff_csatq1', question: "How satisfied are you with our staff's technical skills to meet your business challenges?", type: 'rating' },
    { id: 'staff_csatq2', question: 'How satisfied are you with the professionalism of our resources in terms of reliability, availability, responsibility?', type: 'rating' },
    { id: 'staff_csatq3', question: 'How effectively have our resources been able to deliver their assigned tasks within the schedule?', type: 'rating' },
    { id: 'staff_csatq4', question: 'How effective is the collaboration and communication between the Mastech resources and your team?', type: 'rating' },
    { id: 'staff_csatq5', question: 'How would you evaluate the quality of deliverables of the resources?', type: 'rating' },
    { id: 'staff_csatq6', question: 'Overall, how satisfied are you with the performance of our resources?', type: 'rating' },
    { id: 'staff_csatq7', question: 'What has been the most valuable contribution of our resources?', type: 'text' },
    { id: 'staff_csatq8', question: 'What areas need improvement in this staff augmentation engagement?', type: 'text' },
    { id: 'staff_csatq9', question: 'Would you consider expanding our staffing service to another team or department within the company?', type: 'text' },
  ],
  'Dell Solutions': [
    { id: 'dell_csatq1', question: "How confident are you in our team's ability to consistently deliver value?", type: 'rating' },
    { id: 'dell_csatq2', question: 'How well did the project team meet the established deadlines and milestones or SLAs?', type: 'rating' },
    { id: 'dell_csatq3', question: "How satisfied are you with our team's responsiveness and communication?", type: 'rating' },
    { id: 'dell_csatq4', question: 'How would you evaluate the quality of our deliverables "Delivery Right at first Time"?', type: 'rating' },
    { id: 'dell_csatq5', question: 'How would you rate the overall performance and engagement of our team?', type: 'rating' },
    { id: 'dell_csatq6', question: "What strengths or positive aspects of our team's or individual's performance would you like to highlight?", type: 'text' },
    { id: 'dell_csatq7', question: 'Are there any areas where our team could improve to better support your needs?', type: 'text' },
    { id: 'dell_csatq8', question: 'How can Mastech assist you in achieving your future business vision?', type: 'text' },
  ],
};

// Helper: format datetime string to DD-MMM-YYYY HH:mm IST
const formatDateTimeIST = (dtStr) => {
  if (!dtStr) return 'N/A';
  try {
    const d = new Date(dtStr);
    if (isNaN(d.getTime())) return dtStr;
    const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    const day = String(d.getDate()).padStart(2, '0');
    const mon = months[d.getMonth()];
    const year = d.getFullYear();
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${day}-${mon}-${year} ${hh}:${mm} IST`;
  } catch {
    return dtStr;
  }
};

// Validation helper functions
const validateEmail = (email) => {
  const regex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return regex.test(email);
};

const validatePhone = (phone) => {
  if (!phone) return true; // Optional field
  const regex = /^[\+]?[(]?[0-9]{1,4}[)]?[-\s\.]?[0-9]{1,4}[-\s\.]?[0-9]{1,9}$/;
  return regex.test(phone);
};

const validateCustomerForm = (formData) => {
  const errors = {};

  if (!formData.customerName?.trim()) {
    errors.customerName = 'Customer name is required';
  } else if (formData.customerName.length < 2) {
    errors.customerName = 'Name must be at least 2 characters';
  }

  if (!formData.customerEmail?.trim()) {
    errors.customerEmail = 'Email is required';
  } else if (!validateEmail(formData.customerEmail)) {
    errors.customerEmail = 'Please enter a valid email address';
  }

  if (!formData.company?.trim()) {
    errors.company = 'Company is required';
  }

  if (formData.phone && !validatePhone(formData.phone)) {
    errors.phone = 'Please enter a valid phone number';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors
  };
};

// Star Rating Component
const StarRating = ({ rating, setRating, readonly = false }) => {
  const [hover, setHover] = useState(0);

  return (
    <div className="flex gap-1">
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          disabled={readonly}
          onClick={() => !readonly && setRating(star)}
          onMouseEnter={() => !readonly && setHover(star)}
          onMouseLeave={() => !readonly && setHover(0)}
          className={`transition-all duration-200 ${readonly ? 'cursor-default' : 'cursor-pointer hover:scale-110'}`}
        >
          <Star
            size={28}
            className={`${
              star <= (hover || rating)
                ? 'fill-amber-400 text-amber-400'
                : 'fill-transparent text-gray-300'
            } transition-colors duration-200`}
          />
        </button>
      ))}
    </div>
  );
};

// Project Status Badge Component
const ProjectStatusBadge = ({ status }) => {
  const statusConfig = {
    'Active': { bg: 'bg-emerald-500/20', text: 'text-emerald-300', border: 'border-emerald-400/30' },
    'In Progress': { bg: 'bg-blue-500/20', text: 'text-blue-300', border: 'border-blue-400/30' },
    'Planning': { bg: 'bg-amber-500/20', text: 'text-amber-300', border: 'border-amber-400/30' },
    'Completed': { bg: 'bg-purple-500/20', text: 'text-purple-300', border: 'border-purple-400/30' },
    'On Hold': { bg: 'bg-red-500/20', text: 'text-red-300', border: 'border-red-400/30' },
  };

  const config = statusConfig[status] || statusConfig['Active'];

  return (
    <span className={`px-2 py-1 rounded-lg text-xs font-medium ${config.bg} ${config.text} border ${config.border}`}>
      {status}
    </span>
  );
};

// Customer Survey Form (Public facing - what clients see)
const CustomerSurveyForm = ({ surveyData, onSubmit, onClose }) => {
  const [responses, setResponses] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const questions = surveyQuestions[surveyData?.surveyType] || surveyQuestions['Common (Dev,Support)'];

  const handleSubmit = (e) => {
    e.preventDefault();
    // Here you would submit to BigQuery
    console.log('Survey responses:', responses);
    setSubmitted(true);
    setTimeout(() => onSubmit && onSubmit(responses), 2000);
  };

  if (submitted) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-900 to-slate-900 flex items-center justify-center p-6">
        <div className="bg-white/10 backdrop-blur-xl rounded-3xl p-12 text-center max-w-lg border border-white/20">
          <div className="w-24 h-24 bg-gradient-to-br from-emerald-400 to-teal-500 rounded-full flex items-center justify-center mx-auto mb-6 shadow-lg shadow-emerald-500/30">
            <CheckCircle className="w-12 h-12 text-white" />
          </div>
          <h2 className="text-3xl font-bold text-white mb-4">Thank You!</h2>
          <p className="text-blue-100 text-lg">Your feedback has been submitted successfully. We truly appreciate your time and insights.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-900 to-slate-900">
      {/* Header */}
      <div className="bg-white/5 backdrop-blur-sm border-b border-white/10">
        <div className="max-w-4xl mx-auto px-6 py-6 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 bg-gradient-to-br from-cyan-400 to-blue-600 rounded-2xl flex items-center justify-center shadow-lg shadow-cyan-500/30">
              <span className="text-white font-black text-xl">M</span>
            </div>
            <div>
              <h1 className="text-2xl font-bold text-white tracking-tight">MASTECH DIGITAL</h1>
              <p className="text-blue-200 text-sm">Customer Satisfaction Survey</p>
            </div>
          </div>
        </div>
      </div>

      {/* Survey Content */}
      <div className="max-w-4xl mx-auto px-6 py-10">
        {/* Project Info Card */}
        <div className="bg-white/10 backdrop-blur-xl rounded-2xl p-6 mb-8 border border-white/20">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <p className="text-blue-300 text-sm mb-1">Project</p>
              <p className="text-white font-semibold">{surveyData?.projectName || 'Project Name'}</p>
            </div>
            <div>
              <p className="text-blue-300 text-sm mb-1">Survey Type</p>
              <p className="text-white font-semibold">{surveyData?.surveyType || 'General'}</p>
            </div>
            <div>
              <p className="text-blue-300 text-sm mb-1">Quarter</p>
              <p className="text-white font-semibold">{surveyData?.quarter || 'Q1-2026'}</p>
            </div>
          </div>
        </div>

        {/* Questions */}
        <form onSubmit={handleSubmit} className="space-y-6">
          {questions.map((q, index) => (
            <div
              key={q.id}
              className="bg-white/10 backdrop-blur-xl rounded-2xl p-6 border border-white/20 hover:border-cyan-400/40 transition-all duration-300"
            >
              <div className="flex gap-4">
                <div className="w-10 h-10 bg-gradient-to-br from-cyan-400 to-blue-500 rounded-xl flex items-center justify-center text-white font-bold flex-shrink-0">
                  {index + 1}
                </div>
                <div className="flex-1">
                  <p className="text-white font-medium mb-4 leading-relaxed">{q.question}</p>
                  {q.type === 'rating' ? (
                    <div className="flex items-center gap-4">
                      <StarRating
                        rating={responses[q.id] || 0}
                        setRating={(val) => setResponses({ ...responses, [q.id]: val })}
                      />
                      <span className="text-blue-200 text-sm">
                        {responses[q.id] ? `${responses[q.id]} / 5` : 'Select rating'}
                      </span>
                    </div>
                  ) : (
                    <textarea
                      value={responses[q.id] || ''}
                      onChange={(e) => setResponses({ ...responses, [q.id]: e.target.value })}
                      placeholder="Share your thoughts..."
                      rows={4}
                      className="w-full bg-white/5 border border-white/20 rounded-xl px-4 py-3 text-white placeholder-blue-300/50 focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20 transition-all resize-none"
                    />
                  )}
                </div>
              </div>
            </div>
          ))}

          {/* Submit Button */}
          <button
            type="submit"
            className="w-full bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-semibold py-4 px-8 rounded-xl hover:from-cyan-400 hover:to-blue-500 transition-all duration-300 shadow-lg shadow-cyan-500/30 hover:shadow-cyan-400/40 flex items-center justify-center gap-3 text-lg"
          >
            <Send className="w-5 h-5" />
            Submit Feedback
          </button>
        </form>

        {/* Footer */}
        <div className="mt-12 text-center">
          <p className="text-blue-300/60 text-sm">
            Your feedback is confidential and will help us improve our services.
          </p>
        </div>
      </div>
    </div>
  );
};

// Customer Detail/Edit Modal - Shows project details (read-only) and editable customer fields
const CustomerDetailEditModal = ({ isOpen, onClose, customer, onSave, onSendSurvey }) => {
  const [isEditing, setIsEditing] = useState(false);
  const [editedCustomer, setEditedCustomer] = useState(customer || {});
  const [errors, setErrors] = useState({});
  const [isLoading, setIsLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [apiError, setApiError] = useState(null);

  useEffect(() => {
    if (customer) {
      setEditedCustomer(customer);
      setIsEditing(false);
      setErrors({});
      setSuccess(false);
      setApiError(null);
    }
  }, [customer]);

  if (!isOpen || !customer) return null;

  const handleInputChange = (field, value) => {
    setEditedCustomer({ ...editedCustomer, [field]: value });
    if (errors[field]) {
      setErrors({ ...errors, [field]: null });
    }
  };

  const handleSave = async () => {
    const validation = validateCustomerForm(editedCustomer);
    if (!validation.isValid) {
      setErrors(validation.errors);
      return;
    }

    setIsLoading(true);
    setApiError(null);

    try {
      const response = await fetch(`${API_CONFIG.CUSTOMERS_URL}/${customer.customerId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          customerName: editedCustomer.customerName,
          customerEmail: editedCustomer.customerEmail,
          customerRole: editedCustomer.customerRole,
          company: editedCustomer.company,
          phone: editedCustomer.phone,
          projectName: editedCustomer.projectName,
          projectManager: editedCustomer.projectManager,
          deliveryLead: editedCustomer.deliveryLead,
        }),
      });

      const result = await response.json();

      if (result.success) {
        setSuccess(true);
        setIsEditing(false);
        if (onSave) onSave(editedCustomer);
        setTimeout(() => setSuccess(false), 2000);
      } else {
        setApiError(result.error || 'Failed to update customer. Please try again.');
      }
    } catch (err) {
      console.error('Error updating customer:', err);
      setApiError('Network error. Please check your connection and try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleCancel = () => {
    setEditedCustomer(customer);
    setIsEditing(false);
    setErrors({});
    setApiError(null);
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-gradient-to-br from-slate-900 to-slate-800 rounded-3xl w-full max-w-3xl max-h-[90vh] overflow-hidden border border-white/10 shadow-2xl">
        {/* Header */}
        <div className="bg-gradient-to-r from-cyan-500/20 to-blue-600/20 px-8 py-6 border-b border-white/10">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 bg-gradient-to-br from-cyan-400 to-blue-600 rounded-2xl flex items-center justify-center shadow-lg shadow-cyan-500/30">
                <Building2 className="w-7 h-7 text-white" />
              </div>
              <div>
                <h2 className="text-2xl font-bold text-white">{customer.account}</h2>
                <p className="text-blue-200 text-sm">{customer.vertical} • {customer.bookingQuarter}</p>
              </div>
            </div>
            <button onClick={onClose} className="text-white/60 hover:text-white transition-colors">
              <X className="w-6 h-6" />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="p-8 overflow-y-auto max-h-[60vh]">
          {/* Success/Error Messages */}
          {success && (
            <div className="bg-emerald-500/20 border border-emerald-400/30 rounded-xl p-4 flex items-center gap-3 mb-6">
              <CheckCircle className="w-6 h-6 text-emerald-400" />
              <p className="text-emerald-300 font-medium">Customer details updated successfully!</p>
            </div>
          )}

          {apiError && (
            <div className="bg-red-500/20 border border-red-400/30 rounded-xl p-4 flex items-center gap-3 mb-6">
              <AlertCircle className="w-6 h-6 text-red-400" />
              <p className="text-red-300">{apiError}</p>
            </div>
          )}

          {/* Project Information Section - Partially editable */}
          <div className="bg-slate-800/50 rounded-xl p-6 border border-white/10 mb-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-white font-semibold flex items-center gap-2">
                <Briefcase className="w-5 h-5 text-cyan-400" />
                Project Information
              </h3>
              {!isEditing && (
                <span className="flex items-center gap-1 text-white/40 text-xs bg-white/5 px-2 py-1 rounded-lg">
                  <Lock className="w-3 h-3" />
                  Some fields read-only
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              {/* CHANGE: Project Name is now editable in edit mode */}
              <div>
                <label className="block text-white/40 text-xs uppercase tracking-wider mb-1">Project Name</label>
                {isEditing ? (
                  <input
                    type="text"
                    value={editedCustomer.projectName || ''}
                    onChange={(e) => handleInputChange('projectName', e.target.value)}
                    className="w-full bg-white/5 border border-white/20 rounded-xl px-4 py-2.5 text-white placeholder-white/30 focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20 transition-all text-sm"
                  />
                ) : (
                  <p className="text-white font-medium">{customer.projectName || 'N/A'}</p>
                )}
              </div>
              <div>
                <label className="block text-white/40 text-xs uppercase tracking-wider mb-1">Project ID</label>
                <div className="flex items-center gap-2">
                  <Hash className="w-4 h-4 text-cyan-400" />
                  <p className="text-cyan-300 font-mono">{customer.projectId || 'N/A'}</p>
                </div>
              </div>
              <div>
                <label className="block text-white/40 text-xs uppercase tracking-wider mb-1">Status</label>
                <ProjectStatusBadge status={customer.projectStatus || 'N/A'} />
              </div>
              <div>
                <label className="block text-white/40 text-xs uppercase tracking-wider mb-1">Start Date</label>
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-white/40" />
                  <p className="text-white/70">{customer.startDate || 'N/A'}</p>
                </div>
              </div>
              <div>
                <label className="block text-white/40 text-xs uppercase tracking-wider mb-1">End Date</label>
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-white/40" />
                  <p className="text-white/70">{customer.endDate || 'N/A'}</p>
                </div>
              </div>
              <div>
                <label className="block text-white/40 text-xs uppercase tracking-wider mb-1">Work Type</label>
                <p className="text-white/70">{customer.workType || 'N/A'}</p>
              </div>
            </div>

            {/* CHANGE: Project Manager and Delivery Lead are now editable in edit mode */}
            <div className="grid grid-cols-3 gap-4 mt-4 pt-4 border-t border-white/10">
              <div>
                <label className="block text-white/40 text-xs uppercase tracking-wider mb-1">Project Manager</label>
                {isEditing ? (
                  <input
                    type="text"
                    value={editedCustomer.projectManager || ''}
                    onChange={(e) => handleInputChange('projectManager', e.target.value)}
                    className="w-full bg-white/5 border border-white/20 rounded-xl px-4 py-2.5 text-white placeholder-white/30 focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20 transition-all text-sm"
                  />
                ) : (
                  <p className="text-white/70">{customer.projectManager}</p>
                )}
              </div>
              <div>
                <label className="block text-white/40 text-xs uppercase tracking-wider mb-1">Delivery Lead</label>
                {isEditing ? (
                  <input
                    type="text"
                    value={editedCustomer.deliveryLead || ''}
                    onChange={(e) => handleInputChange('deliveryLead', e.target.value)}
                    className="w-full bg-white/5 border border-white/20 rounded-xl px-4 py-2.5 text-white placeholder-white/30 focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20 transition-all text-sm"
                  />
                ) : (
                  <p className="text-white/70">{customer.deliveryLead}</p>
                )}
              </div>
              <div>
                <label className="block text-white/40 text-xs uppercase tracking-wider mb-1">Deal Owner</label>
                <p className="text-white/70">{customer.dealOwner}</p>
              </div>
            </div>
          </div>

          {/* Customer Information Section - EDITABLE */}
          <div className="bg-white/5 rounded-xl p-6 border border-white/10">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-white font-semibold flex items-center gap-2">
                <User className="w-5 h-5 text-emerald-400" />
                Customer Information
              </h3>
              {!isEditing && (
                <button
                  onClick={() => setIsEditing(true)}
                  className="flex items-center gap-2 px-3 py-1.5 bg-emerald-500/10 border border-emerald-400/30 rounded-lg text-emerald-400 text-sm hover:bg-emerald-500/20 transition-all"
                >
                  <Edit3 className="w-3 h-3" />
                  Edit
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-blue-200 text-sm font-medium mb-2">Customer Name *</label>
                {isEditing ? (
                  <>
                    <input
                      type="text"
                      value={editedCustomer.customerName || ''}
                      onChange={(e) => handleInputChange('customerName', e.target.value)}
                      className={`w-full bg-white/5 border rounded-xl px-4 py-3 text-white placeholder-white/30 focus:outline-none focus:ring-2 transition-all ${
                        errors.customerName
                          ? 'border-red-400 focus:border-red-400 focus:ring-red-400/20'
                          : 'border-white/20 focus:border-emerald-400 focus:ring-emerald-400/20'
                      }`}
                    />
                    {errors.customerName && (
                      <p className="mt-1 text-red-400 text-sm flex items-center gap-1">
                        <AlertCircle className="w-3 h-3" />
                        {errors.customerName}
                      </p>
                    )}
                  </>
                ) : (
                  <p className="text-white font-medium py-3">{customer.customerName}</p>
                )}
              </div>

              <div>
                <label className="block text-blue-200 text-sm font-medium mb-2">Role</label>
                {isEditing ? (
                  <input
                    type="text"
                    value={editedCustomer.customerRole || ''}
                    onChange={(e) => handleInputChange('customerRole', e.target.value)}
                    className="w-full bg-white/5 border border-white/20 rounded-xl px-4 py-3 text-white placeholder-white/30 focus:outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-400/20 transition-all"
                  />
                ) : (
                  <p className="text-white/70 py-3">{customer.customerRole || 'N/A'}</p>
                )}
              </div>

              <div>
                <label className="block text-blue-200 text-sm font-medium mb-2">Email *</label>
                {isEditing ? (
                  <>
                    <input
                      type="email"
                      value={editedCustomer.customerEmail || ''}
                      onChange={(e) => handleInputChange('customerEmail', e.target.value)}
                      className={`w-full bg-white/5 border rounded-xl px-4 py-3 text-white placeholder-white/30 focus:outline-none focus:ring-2 transition-all ${
                        errors.customerEmail
                          ? 'border-red-400 focus:border-red-400 focus:ring-red-400/20'
                          : 'border-white/20 focus:border-emerald-400 focus:ring-emerald-400/20'
                      }`}
                    />
                    {errors.customerEmail && (
                      <p className="mt-1 text-red-400 text-sm flex items-center gap-1">
                        <AlertCircle className="w-3 h-3" />
                        {errors.customerEmail}
                      </p>
                    )}
                  </>
                ) : (
                  <p className="text-cyan-300 py-3">{customer.customerEmail}</p>
                )}
              </div>

              <div>
                <label className="block text-blue-200 text-sm font-medium mb-2">Phone</label>
                {isEditing ? (
                  <>
                    <input
                      type="tel"
                      value={editedCustomer.phone || ''}
                      onChange={(e) => handleInputChange('phone', e.target.value)}
                      className={`w-full bg-white/5 border rounded-xl px-4 py-3 text-white placeholder-white/30 focus:outline-none focus:ring-2 transition-all ${
                        errors.phone
                          ? 'border-red-400 focus:border-red-400 focus:ring-red-400/20'
                          : 'border-white/20 focus:border-emerald-400 focus:ring-emerald-400/20'
                      }`}
                    />
                    {errors.phone && (
                      <p className="mt-1 text-red-400 text-sm flex items-center gap-1">
                        <AlertCircle className="w-3 h-3" />
                        {errors.phone}
                      </p>
                    )}
                  </>
                ) : (
                  <p className="text-white/70 py-3">{customer.phone || 'N/A'}</p>
                )}
              </div>

              <div className="col-span-2">
                <label className="block text-blue-200 text-sm font-medium mb-2">Company *</label>
                {isEditing ? (
                  <>
                    <input
                      type="text"
                      value={editedCustomer.company || ''}
                      onChange={(e) => handleInputChange('company', e.target.value)}
                      className={`w-full bg-white/5 border rounded-xl px-4 py-3 text-white placeholder-white/30 focus:outline-none focus:ring-2 transition-all ${
                        errors.company
                          ? 'border-red-400 focus:border-red-400 focus:ring-red-400/20'
                          : 'border-white/20 focus:border-emerald-400 focus:ring-emerald-400/20'
                      }`}
                    />
                    {errors.company && (
                      <p className="mt-1 text-red-400 text-sm flex items-center gap-1">
                        <AlertCircle className="w-3 h-3" />
                        {errors.company}
                      </p>
                    )}
                  </>
                ) : (
                  <p className="text-white/70 py-3">{customer.company || customer.account}</p>
                )}
              </div>
            </div>

            {/* Edit Mode Actions */}
            {isEditing && (
              <div className="flex items-center justify-end gap-3 mt-6 pt-4 border-t border-white/10">
                <button
                  onClick={handleCancel}
                  disabled={isLoading}
                  className="px-4 py-2 text-white/60 hover:text-white transition-colors disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSave}
                  disabled={isLoading}
                  className="px-6 py-2 bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-semibold rounded-xl hover:from-emerald-400 hover:to-teal-500 transition-all flex items-center gap-2 shadow-lg shadow-emerald-500/30 disabled:opacity-50"
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    <>
                      <Save className="w-4 h-4" />
                      Save Changes
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-8 py-6 border-t border-white/10 flex items-center justify-between bg-slate-900/50">
          <button
            onClick={onClose}
            className="px-6 py-3 bg-white/5 border border-white/10 text-white/70 rounded-xl hover:text-white hover:border-white/30 transition-all"
          >
            Close
          </button>

          <button
            onClick={() => onSendSurvey && onSendSurvey(customer)}
            className="px-6 py-3 bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-semibold rounded-xl hover:from-cyan-400 hover:to-blue-500 transition-all flex items-center gap-2 shadow-lg shadow-cyan-500/30"
          >
            <Send className="w-4 h-4" />
            Send CSAT Survey
          </button>
        </div>
      </div>
    </div>
  );
};

// Success Popup Component
const SuccessPopup = ({ isVisible, onClose }) => {
  useEffect(() => {
    if (isVisible) {
      const timer = setTimeout(() => {
        onClose();
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [isVisible, onClose]);

  if (!isVisible) return null;

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-[60] p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-8 text-center animate-bounce-in">
        <div className="w-16 h-16 bg-emerald-100 rounded-full flex items-center justify-center mx-auto mb-4">
          <CheckCircle className="w-10 h-10 text-emerald-500" />
        </div>
        <h3 className="text-xl font-bold text-gray-800 mb-2">Great News</h3>
        <p className="text-gray-600 text-lg mb-6">
          Successfully sent the survey to the client 👍✨
        </p>
        <button
          onClick={onClose}
          className="px-8 py-3 bg-emerald-500 text-white font-semibold rounded-xl hover:bg-emerald-600 transition-all shadow-lg"
        >
          OK
        </button>
      </div>
    </div>
  );
};

// Add Feedback Modal
const AddFeedbackModal = ({ isOpen, onClose, customers, onSurveysSent }) => {
  const [formData, setFormData] = useState({
    vertical: '',
    account: '',
    projectName: '',
    projectManager: '',
    deliveryLeadName: '',
    customerName: '',
    customerRole: '',
    customerEmail: '',
    phoneNumber: '',
    ccEmail: '',
    surveyType: 'Common (Dev,Support)',
    csatQuarter: 'Q1-2026',
  });
  const [step, setStep] = useState(1);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(false);
  const [showSuccessPopup, setShowSuccessPopup] = useState(false);
  const [dynamicVerticals, setDynamicVerticals] = useState([]);
  const [verticalsLoading, setVerticalsLoading] = useState(false);

  // Fetch dynamic verticals when modal opens
  useEffect(() => {
    if (isOpen) {
      setStep(1);
      setError(null);
      setSuccess(false);
      setShowSuccessPopup(false);
      // Fetch verticals from API
      setVerticalsLoading(true);
      fetch(API_CONFIG.VERTICALS_URL)
        .then(r => r.json())
        .then(json => {
          if (json.success && Array.isArray(json.data)) {
            setDynamicVerticals(json.data);
          }
        })
        .catch(err => console.error('Failed to load verticals:', err))
        .finally(() => setVerticalsLoading(false));
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const surveyTypes = ['Common (Dev,Support)', 'CXO/CTO', 'Staff Augmentation', 'Dell Solutions'];
  const quarters = ['Q1-2026', 'Q2-2026', 'Q3-2026', 'Q4-2026'];

  // Combined: send survey email via SMTP + store in BigQuery in one API call
  const handleSendSurvey = async () => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch(API_CONFIG.SEND_SURVEY_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerEmail: formData.customerEmail,
          customerName: formData.customerName,
          customerRole: formData.customerRole,
          projectName: formData.projectName,
          projectManager: formData.projectManager,
          deliveryLeadName: formData.deliveryLeadName || formData.projectManager,
          surveyType: formData.surveyType,
          quarter: formData.csatQuarter,
          vertical: formData.vertical,
          account: formData.account,
          phoneNumber: formData.phoneNumber,
          ccEmail: formData.ccEmail,
        }),
      });

      const result = await response.json();

      if (result.success) {
        setSuccess(true);
        setShowSuccessPopup(true);
        if (onSurveysSent) onSurveysSent();
      } else {
        setError(result.error || 'Failed to send survey. Please try again.');
      }
    } catch (err) {
      console.error('Error sending survey:', err);
      setError('Network error. Please check your connection and try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSuccessPopupClose = () => {
    setShowSuccessPopup(false);
    onClose();
    setFormData({
      vertical: '',
      account: '',
      projectName: '',
      projectManager: '',
      deliveryLeadName: '',
      customerName: '',
      customerRole: '',
      customerEmail: '',
      phoneNumber: '',
      ccEmail: '',
      surveyType: 'Common (Dev,Support)',
      csatQuarter: 'Q1-2026',
    });
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-gradient-to-br from-slate-900 to-slate-800 rounded-3xl w-full max-w-3xl max-h-[90vh] overflow-hidden border border-white/10 shadow-2xl">
        {/* Header */}
        <div className="bg-gradient-to-r from-cyan-500/20 to-blue-600/20 px-8 py-6 border-b border-white/10">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-gradient-to-br from-cyan-400 to-blue-600 rounded-xl flex items-center justify-center">
                <MessageSquare className="w-6 h-6 text-white" />
              </div>
              <div>
                <h2 className="text-2xl font-bold text-white">Customer Satisfaction Survey</h2>
                <p className="text-blue-200 text-sm">Send CSAT survey to your client</p>
              </div>
            </div>
            <button onClick={onClose} className="text-white/60 hover:text-white transition-colors">
              <X className="w-6 h-6" />
            </button>
          </div>

          {/* Progress Steps */}
          <div className="flex items-center gap-4 mt-6">
            {[1, 2, 3].map((s) => (
              <div key={s} className="flex items-center gap-2">
                <div className={`w-8 h-8 rounded-full flex items-center justify-center font-semibold text-sm transition-all ${
                  step >= s ? 'bg-cyan-500 text-white' : 'bg-white/10 text-white/40'
                }`}>
                  {s}
                </div>
                <span className={`text-sm ${step >= s ? 'text-white' : 'text-white/40'}`}>
                  {s === 1 ? 'Customer Info' : s === 2 ? 'Survey Type' : 'Preview & Send'}
                </span>
                {s < 3 && <ChevronRight className="w-4 h-4 text-white/20 mx-2" />}
              </div>
            ))}
          </div>
        </div>

        {/* Content */}
        <div className="p-8 overflow-y-auto max-h-[60vh]">
          {step === 1 && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 gap-6">
                <div>
                  <label className="block text-blue-200 text-sm font-medium mb-2">Vertical</label>
                  <select
                    value={formData.vertical}
                    onChange={(e) => setFormData({ ...formData, vertical: e.target.value })}
                    disabled={verticalsLoading}
                    className="w-full bg-white border border-gray-300 rounded-xl px-4 py-3 text-black font-medium focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20 transition-all"
                  >
                    <option value="" style={{ color: '#000000' }}>{verticalsLoading ? 'Loading...' : 'Select Vertical'}</option>
                    {dynamicVerticals.map(v => (
                      <option key={v} value={v} style={{ color: '#000000' }}>{v}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-blue-200 text-sm font-medium mb-2">Account</label>
                  <input
                    type="text"
                    value={formData.account}
                    onChange={(e) => setFormData({ ...formData, account: e.target.value })}
                    placeholder="Enter account name"
                    className="w-full bg-white/5 border border-white/20 rounded-xl px-4 py-3 text-white placeholder-white/30 focus:outline-none focus:border-cyan-400"
                  />
                </div>
              </div>

              <div>
                <label className="block text-blue-200 text-sm font-medium mb-2">Project Name</label>
                <input
                  type="text"
                  value={formData.projectName}
                  onChange={(e) => setFormData({ ...formData, projectName: e.target.value })}
                  placeholder="Enter project name"
                  className="w-full bg-white/5 border border-white/20 rounded-xl px-4 py-3 text-white placeholder-white/30 focus:outline-none focus:border-cyan-400"
                />
              </div>

              <div className="grid grid-cols-2 gap-6">
                <div>
                  <label className="block text-blue-200 text-sm font-medium mb-2">Project Manager</label>
                  <input
                    type="text"
                    value={formData.projectManager}
                    onChange={(e) => setFormData({ ...formData, projectManager: e.target.value })}
                    placeholder="Enter PM name"
                    className="w-full bg-white/5 border border-white/20 rounded-xl px-4 py-3 text-white placeholder-white/30 focus:outline-none focus:border-cyan-400"
                  />
                </div>
                <div>
                  <label className="block text-blue-200 text-sm font-medium mb-2">Delivery Lead Name</label>
                  <input
                    type="text"
                    value={formData.deliveryLeadName}
                    onChange={(e) => setFormData({ ...formData, deliveryLeadName: e.target.value })}
                    placeholder="Enter DL name"
                    className="w-full bg-white/5 border border-white/20 rounded-xl px-4 py-3 text-white placeholder-white/30 focus:outline-none focus:border-cyan-400"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-6">
                <div>
                  <label className="block text-blue-200 text-sm font-medium mb-2">Customer Name *</label>
                  <input
                    type="text"
                    value={formData.customerName}
                    onChange={(e) => setFormData({ ...formData, customerName: e.target.value })}
                    placeholder="Enter customer name"
                    className="w-full bg-white/5 border border-white/20 rounded-xl px-4 py-3 text-white placeholder-white/30 focus:outline-none focus:border-cyan-400"
                    required
                  />
                </div>
                <div>
                  <label className="block text-blue-200 text-sm font-medium mb-2">Customer Role</label>
                  <input
                    type="text"
                    value={formData.customerRole}
                    onChange={(e) => setFormData({ ...formData, customerRole: e.target.value })}
                    placeholder="e.g., IT Director"
                    className="w-full bg-white/5 border border-white/20 rounded-xl px-4 py-3 text-white placeholder-white/30 focus:outline-none focus:border-cyan-400"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-6">
                <div>
                  <label className="block text-blue-200 text-sm font-medium mb-2">Customer Email *</label>
                  <input
                    type="email"
                    value={formData.customerEmail}
                    onChange={(e) => setFormData({ ...formData, customerEmail: e.target.value })}
                    placeholder="customer@company.com"
                    className="w-full bg-white/5 border border-white/20 rounded-xl px-4 py-3 text-white placeholder-white/30 focus:outline-none focus:border-cyan-400"
                    required
                  />
                </div>
                <div>
                  <label className="block text-blue-200 text-sm font-medium mb-2">Phone Number</label>
                  <input
                    type="tel"
                    value={formData.phoneNumber}
                    onChange={(e) => setFormData({ ...formData, phoneNumber: e.target.value })}
                    placeholder="+1 (555) 000-0000"
                    className="w-full bg-white/5 border border-white/20 rounded-xl px-4 py-3 text-white placeholder-white/30 focus:outline-none focus:border-cyan-400"
                  />
                </div>
              </div>

              <div>
                <label className="block text-blue-200 text-sm font-medium mb-2">CC Email (Optional)</label>
                <input
                  type="email"
                  value={formData.ccEmail}
                  onChange={(e) => setFormData({ ...formData, ccEmail: e.target.value })}
                  placeholder="cc@company.com"
                  className="w-full bg-white/5 border border-white/20 rounded-xl px-4 py-3 text-white placeholder-white/30 focus:outline-none focus:border-cyan-400"
                />
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-6">
              <div>
                <label className="block text-blue-200 text-sm font-medium mb-2">Select Survey Type</label>
                <select
                  value={formData.surveyType}
                  onChange={(e) => setFormData({ ...formData, surveyType: e.target.value })}
                  style={{ color: '#000000' }}
                  className="w-full bg-white border border-gray-300 rounded-xl px-4 py-3 text-black font-medium focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20 transition-all mb-4"
                >
                  <option value="" style={{ color: '#000000' }}>-- Select Survey Type --</option>
                  {surveyTypes.map((t) => (
                    <option key={t} value={t} style={{ color: '#000000' }}>{t}</option>
                  ))}
                </select>
                {/* Survey type card buttons removed - use dropdown above to select survey type */}
              </div>

              <div>
                <label className="block text-blue-200 text-sm font-medium mb-2">CSAT Quarter</label>
                <select
                  value={formData.csatQuarter}
                  onChange={(e) => setFormData({ ...formData, csatQuarter: e.target.value })}
                  style={{ color: '#000000' }}
                  className="w-full bg-white border border-gray-300 rounded-xl px-4 py-3 text-black font-medium focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20 transition-all"
                >
                  {quarters.map((q) => (
                    <option key={q} value={q} style={{ color: '#000000' }}>{q}</option>
                  ))}
                </select>
              </div>

              {/* Questions Preview */}
              <div>
                <label className="block text-blue-200 text-sm font-medium mb-4">Survey Questions Preview</label>
                <div className="bg-white/5 rounded-xl p-4 max-h-60 overflow-y-auto space-y-3">
                  {surveyQuestions[formData.surveyType]?.map((q, i) => (
                    <div key={q.id} className="flex items-start gap-3">
                      <span className="w-6 h-6 bg-cyan-500/20 text-cyan-400 rounded-md flex items-center justify-center text-xs font-semibold flex-shrink-0">
                        {i + 1}
                      </span>
                      <div className="flex-1">
                        <p className="text-white/80 text-sm">{q.question}</p>
                        <span className={`text-xs mt-1 inline-block px-2 py-0.5 rounded ${
                          q.type === 'rating' ? 'bg-amber-500/20 text-amber-300' : 'bg-blue-500/20 text-blue-300'
                        }`}>
                          {q.type === 'rating' ? 'Rating' : 'Text'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-6">
              {/* Success Message */}
              {success && (
                <div className="bg-emerald-500/20 border border-emerald-400/30 rounded-xl p-4 flex items-center gap-3">
                  <CheckCircle className="w-6 h-6 text-emerald-400" />
                  <div>
                    <p className="text-emerald-300 font-medium">Survey invitation sent successfully!</p>
                    <p className="text-emerald-200/70 text-sm">Survey invitation sent successfully to {formData.customerEmail}!</p>
                  </div>
                </div>
              )}

              {/* Error Message */}
              {error && (
                <div className="bg-red-500/20 border border-red-400/30 rounded-xl p-4 flex items-center gap-3">
                  <AlertCircle className="w-6 h-6 text-red-400" />
                  <div>
                    <p className="text-red-300 font-medium">Failed to send survey</p>
                    <p className="text-red-200/70 text-sm">{error}</p>
                  </div>
                </div>
              )}

              {/* Summary Card */}
              <div className="bg-gradient-to-br from-cyan-500/10 to-blue-600/10 rounded-xl p-6 border border-cyan-400/20">
                <h4 className="text-white font-semibold mb-4 flex items-center gap-2">
                  <Eye className="w-5 h-5 text-cyan-400" />
                  Survey Summary
                </h4>
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <p className="text-blue-300">Vertical</p>
                    <p className="text-white font-medium">{formData.vertical || 'Not specified'}</p>
                  </div>
                  <div>
                    <p className="text-blue-300">Account</p>
                    <p className="text-white font-medium">{formData.account || 'Not specified'}</p>
                  </div>
                  <div>
                    <p className="text-blue-300">Project</p>
                    <p className="text-white font-medium">{formData.projectName || 'Not specified'}</p>
                  </div>
                  <div>
                    <p className="text-blue-300">Project Manager</p>
                    <p className="text-white font-medium">{formData.projectManager || 'Not specified'}</p>
                  </div>
                  <div>
                    <p className="text-blue-300">Delivery Lead</p>
                    <p className="text-white font-medium">{formData.deliveryLeadName || formData.projectManager || 'Not specified'}</p>
                  </div>
                  <div>
                    <p className="text-blue-300">Customer Name</p>
                    <p className="text-white font-medium">{formData.customerName || 'Not specified'}</p>
                  </div>
                  <div>
                    <p className="text-blue-300">Customer Role</p>
                    <p className="text-white font-medium">{formData.customerRole || 'Not specified'}</p>
                  </div>
                  <div>
                    <p className="text-blue-300">Customer Email</p>
                    <p className="text-white font-medium">{formData.customerEmail || 'Not specified'}</p>
                  </div>
                  <div>
                    <p className="text-blue-300">Phone Number</p>
                    <p className="text-white font-medium">{formData.phoneNumber || 'Not specified'}</p>
                  </div>
                  {formData.ccEmail && (
                    <div>
                      <p className="text-blue-300">CC Email</p>
                      <p className="text-white font-medium">{formData.ccEmail}</p>
                    </div>
                  )}
                  <div>
                    <p className="text-blue-300">Survey Type</p>
                    <p className="text-white font-medium">{formData.surveyType}</p>
                  </div>
                  <div>
                    <p className="text-blue-300">Quarter</p>
                    <p className="text-white font-medium">{formData.csatQuarter}</p>
                  </div>
                </div>
              </div>

              {/* Email Preview */}
              <div>
                <label className="block text-blue-200 text-sm font-medium mb-4">Email Preview</label>
                <div className="bg-white rounded-xl overflow-hidden max-h-96 overflow-y-auto">
                  {/* Email Header */}
                  <div className="border-b p-4 bg-gray-50">
                    <p className="text-sm text-gray-600"><span className="font-medium">To:</span> {formData.customerEmail || 'customer@email.com'}</p>
                    {formData.ccEmail && <p className="text-sm text-gray-600"><span className="font-medium">CC:</span> {formData.ccEmail}</p>}
                    <p className="text-sm text-gray-600"><span className="font-medium">Subject:</span> Customer Satisfaction Survey - {formData.projectName || 'Mastech Digital'}</p>
                  </div>

                  {/* Email Body - HTML Preview */}
                  <div className="p-6">
                    {/* Header Banner */}
                    <div className="bg-gradient-to-r from-cyan-500 to-blue-600 rounded-t-xl p-6 text-center">
                      <h2 className="text-white text-xl font-bold">MASTECH DIGITAL</h2>
                      <p className="text-white/80 text-sm">Customer Satisfaction Survey</p>
                    </div>

                    {/* Content */}
                    <div className="border border-t-0 border-gray-200 rounded-b-xl p-6">
                      <p className="text-gray-800 mb-4">Hi {formData.customerName || '[Customer Name]'},</p>

                      <p className="text-gray-600 mb-4 leading-relaxed">
                        We truly value your partnership and the trust you've placed in Mastech Digital.
                      </p>

                      <p className="text-gray-600 mb-6 leading-relaxed">
                        To help us continually enhance our delivery quality and overall customer experience, we'd greatly appreciate your honest feedback through a short Customer Satisfaction (CSAT) survey. It takes just <strong>3–5 minutes</strong> of your time.
                      </p>

                      {/* CTA Button */}
                      <div className="text-center my-6">
                        <a
                          href={generateSurveyLink(formData)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-block text-black font-semibold py-3 px-8 rounded-xl hover:opacity-90 transition-all shadow-lg border-2 border-black"
                          style={{ backgroundColor: '#38BDF8' }}
                        >
                          Click Here to Submit Your Feedback
                        </a>
                      </div>

                      <p className="text-gray-600 mb-4 leading-relaxed">
                        Your insights are incredibly important to us and will directly guide improvements that benefit you and our other valued clients.
                      </p>

                      <p className="text-gray-600 mb-6 leading-relaxed">
                        Thank you in advance for taking a moment to share your perspective—we sincerely appreciate it!
                      </p>

                      {/* Signature */}
                      <div className="border-t pt-4 mt-4">
                        <p className="text-gray-500">Warm regards,</p>
                        <p className="text-gray-800 font-semibold">{formData.deliveryLeadName || formData.projectManager || '[Delivery Lead Name]'}</p>
                        <p className="text-gray-500">Delivery Lead</p>
                        <p className="text-blue-600 font-medium">Mastech Digital</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-8 py-6 border-t border-white/10 flex items-center justify-between">
          <button
            onClick={() => step > 1 ? setStep(step - 1) : onClose()}
            disabled={isLoading}
            className="px-6 py-3 text-white/60 hover:text-white transition-colors flex items-center gap-2 disabled:opacity-50"
          >
            <ArrowLeft className="w-4 h-4" />
            {step > 1 ? 'Back' : 'Cancel'}
          </button>

          {step < 3 ? (
            <button
              onClick={() => setStep(step + 1)}
              disabled={step === 1 && (!formData.customerName || !formData.customerEmail || !formData.projectName)}
              className="px-8 py-3 bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-semibold rounded-xl hover:from-cyan-400 hover:to-blue-500 transition-all flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Continue
              <ChevronRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              onClick={handleSendSurvey}
              disabled={isLoading || success}
              className="px-8 py-3 bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-semibold rounded-xl hover:from-emerald-400 hover:to-teal-500 transition-all flex items-center gap-2 shadow-lg shadow-emerald-500/30 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Sending...
                </>
              ) : success ? (
                <>
                  <CheckCircle className="w-4 h-4" />
                  Sent!
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  Send Survey
                </>
              )}
            </button>
          )}
        </div>
      </div>
      <SuccessPopup isVisible={showSuccessPopup} onClose={handleSuccessPopupClose} />
    </div>
  );
};

// Multi-select Dropdown Component for FilterModal
const MultiSelectDropdown = ({ label, placeholder, options, selected, onChange, disabled, loading }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const dropdownRef = React.useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) setIsOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filtered = options.filter(o => o.toLowerCase().includes(search.toLowerCase()));

  const toggleOption = (opt) => {
    if (selected.includes(opt)) onChange(selected.filter(s => s !== opt));
    else onChange([...selected, opt]);
  };

  const toggleAll = () => {
    if (selected.length === filtered.length) onChange([]);
    else onChange([...filtered]);
  };

  return (
    <div className="space-y-2" ref={dropdownRef}>
      <label className="block text-sm font-semibold text-white/80">{label}</label>
      <button
        type="button"
        disabled={disabled || loading}
        onClick={() => !disabled && !loading && setIsOpen(!isOpen)}
        className={`w-full flex items-center justify-between px-4 py-3 rounded-xl border text-left transition-all ${
          disabled
            ? 'bg-white/[0.02] border-white/5 text-white/25 cursor-not-allowed'
            : isOpen
            ? 'bg-white/10 border-cyan-400/50 ring-2 ring-cyan-400/20 text-white'
            : 'bg-white/5 border-white/10 text-white/70 hover:border-white/30'
        }`}
      >
        <span className="truncate">
          {loading ? (
            <span className="flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Loading...</span>
          ) : selected.length === 0 ? (
            <span className="text-white/40">{placeholder}</span>
          ) : selected.length <= 2 ? (
            selected.join(', ')
          ) : (
            `${selected.length} selected`
          )}
        </span>
        <svg className={`w-4 h-4 text-white/40 transition-transform ${isOpen ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
      </button>

      {selected.length > 0 && !disabled && (
        <div className="flex flex-wrap gap-1.5">
          {selected.map(s => (
            <span key={s} className="inline-flex items-center gap-1 px-2.5 py-1 bg-cyan-500/20 text-cyan-300 rounded-lg text-xs font-medium border border-cyan-400/20">
              {s}
              <button type="button" onClick={(e) => { e.stopPropagation(); toggleOption(s); }} className="hover:text-white transition-colors">
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      {isOpen && !disabled && (
        <div className="z-[80] mt-1 w-full max-h-64 bg-slate-800/95 backdrop-blur-xl border border-white/15 rounded-xl shadow-2xl shadow-black/40 overflow-hidden">
          <div className="p-2 border-b border-white/10">
            <input
              type="text"
              placeholder="Search..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white text-sm placeholder-white/30 focus:outline-none focus:border-cyan-400/50"
              autoFocus
            />
          </div>
          <div className="max-h-48 overflow-y-auto">
            {filtered.length > 0 && (
              <button type="button" onClick={toggleAll}
                className="w-full flex items-center gap-3 px-4 py-2.5 text-left hover:bg-white/5 transition-colors border-b border-white/5">
                <div className={`w-4 h-4 rounded border flex items-center justify-center flex-shrink-0 ${
                  selected.length === filtered.length ? 'bg-cyan-500 border-cyan-500' : 'border-white/30'
                }`}>
                  {selected.length === filtered.length && <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" /></svg>}
                  {selected.length > 0 && selected.length < filtered.length && <div className="w-2 h-0.5 bg-white/60 rounded" />}
                </div>
                <span className="text-white/60 text-sm font-medium">Select All ({filtered.length})</span>
              </button>
            )}
            {filtered.map(opt => (
              <button key={opt} type="button" onClick={() => toggleOption(opt)}
                className="w-full flex items-center gap-3 px-4 py-2.5 text-left hover:bg-white/5 transition-colors">
                <div className={`w-4 h-4 rounded border flex items-center justify-center flex-shrink-0 ${
                  selected.includes(opt) ? 'bg-cyan-500 border-cyan-500' : 'border-white/30'
                }`}>
                  {selected.includes(opt) && <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" /></svg>}
                </div>
                <span className="text-white/90 text-sm">{opt}</span>
              </button>
            ))}
            {filtered.length === 0 && (
              <div className="px-4 py-6 text-center text-white/30 text-sm">No matches found</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

// Vertical Filter Popup Modal
const FilterModal = ({ isOpen, onClose, onApply, customers, initialFilters }) => {
  const [verticalAccountMap, setVerticalAccountMap] = useState({});
  const [allVerticals, setAllVerticals] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedVerticals, setSelectedVerticals] = useState(initialFilters?.verticals || []);
  const [selectedAccounts, setSelectedAccounts] = useState(initialFilters?.accounts || []);

  // Fetch distinct Vertical→Account mapping on mount
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;

    const fetchData = async () => {
      setLoading(true);
      try {
        // Fetch all customers from backend (Customer_Details table)
        const res = await fetch(API_CONFIG.CUSTOMERS_URL);
        const json = await res.json();
        const data = (json.success && Array.isArray(json.data)) ? json.data : [];

        // Also merge local customers for completeness
        const allData = [...data, ...customers];

        // Build Vertical → unique Accounts mapping
        const vMap = {};
        allData.forEach(row => {
          const v = row.Vertical || row.vertical;
          const a = row.Account || row.account;
          if (v) {
            if (!vMap[v]) vMap[v] = new Set();
            if (a) vMap[v].add(a);
          }
        });

        if (!cancelled) {
          // Convert sets to sorted arrays
          const sorted = {};
          Object.keys(vMap).sort().forEach(v => {
            sorted[v] = Array.from(vMap[v]).sort();
          });
          setVerticalAccountMap(sorted);
          setAllVerticals(Object.keys(sorted));
        }
      } catch (err) {
        console.error('FilterModal: Failed to fetch filter data:', err);
        // Fallback to local customers data
        if (!cancelled) {
          const vMap = {};
          customers.forEach(row => {
            const v = row.vertical;
            const a = row.account;
            if (v) {
              if (!vMap[v]) vMap[v] = new Set();
              if (a) vMap[v].add(a);
            }
          });
          const sorted = {};
          Object.keys(vMap).sort().forEach(v => {
            sorted[v] = Array.from(vMap[v]).sort();
          });
          setVerticalAccountMap(sorted);
          setAllVerticals(Object.keys(sorted));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchData();
    return () => { cancelled = true; };
  }, [isOpen, customers]);

  // Sync initial filters when modal opens
  useEffect(() => {
    if (isOpen) {
      setSelectedVerticals(initialFilters?.verticals || []);
      setSelectedAccounts(initialFilters?.accounts || []);
    }
  }, [isOpen, initialFilters]);

  // Get available accounts based on selected verticals
  const availableAccounts = React.useMemo(() => {
    if (selectedVerticals.length === 0) return [];
    const accountSet = new Set();
    selectedVerticals.forEach(v => {
      (verticalAccountMap[v] || []).forEach(a => accountSet.add(a));
    });
    return Array.from(accountSet).sort();
  }, [selectedVerticals, verticalAccountMap]);

  // When verticals change, prune accounts that are no longer valid
  useEffect(() => {
    if (selectedVerticals.length === 0) {
      setSelectedAccounts([]);
    } else {
      setSelectedAccounts(prev => prev.filter(a => availableAccounts.includes(a)));
    }
  }, [availableAccounts, selectedVerticals]);

  const handleApply = () => {
    onApply({ verticals: selectedVerticals, accounts: selectedAccounts });
    onClose();
  };

  const handleClearAll = () => {
    setSelectedVerticals([]);
    setSelectedAccounts([]);
  };

  const totalActive = selectedVerticals.length + selectedAccounts.length;

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-[70] p-4"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="bg-gradient-to-b from-slate-800 to-slate-900 rounded-2xl shadow-2xl shadow-black/50 border border-white/15 w-full max-w-[680px] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-gradient-to-br from-cyan-400/20 to-blue-500/20 rounded-xl flex items-center justify-center">
              <Filter className="w-5 h-5 text-cyan-400" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">Filter Projects</h2>
              <p className="text-white/40 text-xs mt-0.5">
                {totalActive > 0 ? `${totalActive} filter${totalActive !== 1 ? 's' : ''} active` : 'No filters applied'}
              </p>
            </div>
          </div>
          <button onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-white/10 text-white/40 hover:text-white transition-all">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="px-6 py-6 space-y-6">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-12 text-white/40">
              <Loader2 className="w-8 h-8 animate-spin mb-3 text-cyan-400" />
              <span className="text-sm">Loading filter options...</span>
            </div>
          ) : (
            <>
              {/* Verticals Multi-select */}
              <div className="relative">
                <MultiSelectDropdown
                  label="Select Vertical(s)"
                  placeholder="All Verticals"
                  options={allVerticals}
                  selected={selectedVerticals}
                  onChange={setSelectedVerticals}
                  disabled={false}
                  loading={false}
                />
              </div>

              {/* Accounts Multi-select */}
              <div className="relative">
                <MultiSelectDropdown
                  label="Select Account(s)"
                  placeholder={selectedVerticals.length === 0 ? 'Select a Vertical first' : 'All Accounts'}
                  options={availableAccounts}
                  selected={selectedAccounts}
                  onChange={setSelectedAccounts}
                  disabled={selectedVerticals.length === 0}
                  loading={false}
                />
              </div>

              {/* Summary */}
              {totalActive > 0 && (
                <div className="flex items-center gap-2 px-4 py-3 bg-cyan-500/10 border border-cyan-400/20 rounded-xl">
                  <CheckCircle className="w-4 h-4 text-cyan-400 flex-shrink-0" />
                  <span className="text-cyan-200 text-sm">
                    {selectedVerticals.length > 0 && <span className="font-semibold">{selectedVerticals.length} Vertical{selectedVerticals.length !== 1 ? 's' : ''}</span>}
                    {selectedVerticals.length > 0 && selectedAccounts.length > 0 && <span> and </span>}
                    {selectedAccounts.length > 0 && <span className="font-semibold">{selectedAccounts.length} Account{selectedAccounts.length !== 1 ? 's' : ''}</span>}
                    {' '}selected
                  </span>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-white/10 bg-white/[0.02]">
          <button onClick={handleClearAll}
            className="px-4 py-2 text-white/50 hover:text-white text-sm font-medium transition-colors">
            Clear All
          </button>
          <div className="flex items-center gap-3">
            <button onClick={onClose}
              className="px-5 py-2.5 bg-white/5 border border-white/10 text-white/70 font-medium rounded-xl hover:bg-white/10 hover:text-white transition-all text-sm">
              Cancel
            </button>
            <button onClick={handleApply}
              className="px-6 py-2.5 bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-semibold rounded-xl hover:from-cyan-400 hover:to-blue-500 transition-all shadow-lg shadow-cyan-500/25 text-sm">
              Apply Filters
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// Analytics Dashboard Component
const AnalyticsDashboard = ({ customers = [] }) => {
  // Real analytics state
  const [analyticsData, setAnalyticsData] = useState(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(true);
  const [analyticsError, setAnalyticsError] = useState(null);

  // AI Insights state
  const [aiInsights, setAiInsights] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState(null);

  // Interactive state for vertical → account → survey flow
  const [selectedVertical, setSelectedVertical] = useState(null);
  const [verticalAccounts, setVerticalAccounts] = useState([]);
  const [selectedAccount, setSelectedAccount] = useState(null);
  const [accountForm, setAccountForm] = useState({
    projectName: '', projectManager: '', deliveryLeadName: '',
    customerName: '', customerRole: '', customerEmail: '', phoneNumber: ''
  });
  const [showSurveyStep, setShowSurveyStep] = useState(false);
  const [surveyType, setSurveyType] = useState('');
  const [ccEmail, setCcEmail] = useState('');
  const [csatQuarter, setCsatQuarter] = useState('Q1-2026');
  const [isLoadingAccounts, setIsLoadingAccounts] = useState(false);
  const [isSendingSurvey, setIsSendingSurvey] = useState(false);
  const [surveySuccess, setSurveySuccess] = useState(false);
  const [surveyError, setSurveyError] = useState(null);
  const [formSaved, setFormSaved] = useState(false);
  const [showSuccessPopup, setShowSuccessPopup] = useState(false);

  const analyticsQuarters = ['Q1-2026', 'Q2-2026', 'Q3-2026', 'Q4-2026'];

  // Fetch real analytics data on mount
  useEffect(() => {
    const fetchAnalytics = async () => {
      setAnalyticsLoading(true);
      setAnalyticsError(null);
      try {
        const res = await fetch(API_CONFIG.ANALYTICS_URL);
        const json = await res.json();
        if (json.success) {
          setAnalyticsData(json.data);
        } else {
          setAnalyticsError(json.error || 'Failed to load analytics');
        }
      } catch (err) {
        console.error('Analytics fetch error:', err);
        setAnalyticsError('Failed to load analytics data');
      } finally {
        setAnalyticsLoading(false);
      }
    };
    fetchAnalytics();
  }, []);

  // Generate AI Insights
  const handleGenerateInsights = async () => {
    setAiLoading(true);
    setAiError(null);
    setAiInsights('');
    try {
      const res = await fetch(API_CONFIG.AI_INSIGHTS_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const json = await res.json();
      if (json.success) {
        setAiInsights(json.insights);
      } else {
        setAiError(json.error || 'Failed to generate insights');
      }
    } catch (err) {
      console.error('AI insights error:', err);
      setAiError('Failed to connect to AI service');
    } finally {
      setAiLoading(false);
    }
  };

  // Derived data from analytics
  const verticalData = analyticsData?.verticalData || [];
  const trendData = analyticsData?.trendData || [];
  const surveyTypeDistribution = analyticsData?.surveyTypeDistribution || [];
  const distColors = ['bg-cyan-500', 'bg-purple-500', 'bg-amber-500', 'bg-emerald-500', 'bg-rose-500', 'bg-indigo-500'];
  const maxDistCount = Math.max(...surveyTypeDistribution.map(d => d.count), 1);

  // Handle vertical selection - fetch accounts from BigQuery
  const handleVerticalClick = async (verticalName) => {
    setSelectedVertical(verticalName);
    setSelectedAccount(null);
    setShowSurveyStep(false);
    setSurveySuccess(false);
    setSurveyError(null);
    setFormSaved(false);
    setIsLoadingAccounts(true);
    try {
      const response = await fetch(`${API_CONFIG.CUSTOMERS_URL}?vertical=${encodeURIComponent(verticalName)}`);
      const result = await response.json();
      if (result.success && Array.isArray(result.data) && result.data.length > 0) {
        setVerticalAccounts(result.data);
      } else {
        const filtered = customers.filter(c => c.vertical === verticalName);
        setVerticalAccounts(filtered);
      }
    } catch (err) {
      console.error('Error fetching accounts for vertical:', err);
      const filtered = customers.filter(c => c.vertical === verticalName);
      setVerticalAccounts(filtered);
    } finally {
      setIsLoadingAccounts(false);
    }
  };

  const handleAccountSelect = (account) => {
    setSelectedAccount(account);
    setAccountForm({
      projectName: account.projectName || '',
      projectManager: account.projectManager || '',
      deliveryLeadName: account.deliveryLead || account.deliveryLeadName || '',
      customerName: account.customerName || '',
      customerRole: account.customerRole || '',
      customerEmail: account.customerEmail || '',
      phoneNumber: account.phone || account.phoneNumber || '',
    });
    setShowSurveyStep(false);
    setSurveySuccess(false);
    setSurveyError(null);
    setFormSaved(false);
  };

  const handleFormChange = (field, value) => {
    setAccountForm(prev => ({ ...prev, [field]: value }));
    setFormSaved(false);
  };

  const handleSaveForm = () => {
    console.log('Saved account form (local state):', accountForm);
    setFormSaved(true);
    setTimeout(() => setFormSaved(false), 2000);
  };

  const handleContinue = () => {
    setShowSurveyStep(true);
    setSurveyType('');
    setSurveySuccess(false);
    setSurveyError(null);
  };

  const handleSendSurvey = async () => {
    if (!surveyType) { setSurveyError('Please select a survey type.'); return; }
    if (!accountForm.customerEmail) { setSurveyError('Customer email is required.'); return; }
    setIsSendingSurvey(true);
    setSurveyError(null);
    try {
      const response = await fetch(API_CONFIG.SEND_SURVEY_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerEmail: accountForm.customerEmail, customerName: accountForm.customerName,
          customerRole: accountForm.customerRole, projectName: accountForm.projectName,
          projectManager: accountForm.projectManager,
          deliveryLeadName: accountForm.deliveryLeadName || accountForm.projectManager,
          surveyType, quarter: csatQuarter, vertical: selectedVertical,
          account: selectedAccount?.account || '', phoneNumber: accountForm.phoneNumber, ccEmail,
        }),
      });
      const result = await response.json();
      if (result.success) { setSurveySuccess(true); setShowSuccessPopup(true); }
      else { setSurveyError(result.error || 'Failed to send survey.'); }
    } catch (err) {
      setSurveyError('Network error. Please check your connection.');
    } finally {
      setIsSendingSurvey(false);
    }
  };

  if (analyticsLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-24">
        <Loader2 className="w-10 h-10 text-cyan-400 animate-spin mb-4" />
        <p className="text-white/60">Loading analytics data from BigQuery...</p>
      </div>
    );
  }

  if (analyticsError) {
    return (
      <div className="flex flex-col items-center justify-center py-24">
        <AlertCircle className="w-10 h-10 text-red-400 mb-4" />
        <p className="text-red-300 font-medium mb-2">{analyticsError}</p>
        <button onClick={() => window.location.reload()} className="text-cyan-400 hover:text-cyan-300 text-sm underline">Retry</button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* KPI Cards - Real Data */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-gradient-to-br from-cyan-500/20 to-cyan-600/10 rounded-2xl p-6 border border-cyan-400/20">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-cyan-200 text-sm">Surveys Sent</p>
              <p className="text-3xl font-bold text-white mt-1">{analyticsData?.totalSent || 0}</p>
            </div>
            <div className="w-12 h-12 bg-cyan-500/20 rounded-xl flex items-center justify-center">
              <FileText className="w-6 h-6 text-cyan-400" />
            </div>
          </div>
          <div className="mt-4 flex items-center gap-2 text-xs">
            <Mail className="w-4 h-4 text-blue-300" />
            <span className="text-blue-300">{analyticsData?.totalReceived || 0} received</span>
          </div>
        </div>

        <div className="bg-gradient-to-br from-emerald-500/20 to-emerald-600/10 rounded-2xl p-6 border border-emerald-400/20">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-emerald-200 text-sm">Avg CSAT Score</p>
              <p className="text-3xl font-bold text-white mt-1">{analyticsData?.avgScore || '0.0'}</p>
            </div>
            <div className="w-12 h-12 bg-emerald-500/20 rounded-xl flex items-center justify-center">
              <Star className="w-6 h-6 text-emerald-400" />
            </div>
          </div>
          <div className="mt-4 flex items-center gap-1">
            {[1,2,3,4,5].map(s => (
              <Star key={s} size={14} className={s <= Math.round(analyticsData?.avgScore || 0) ? 'fill-amber-400 text-amber-400' : 'text-white/20'} />
            ))}
            <span className="text-white/40 text-xs ml-1">/ 5.0</span>
          </div>
        </div>

        <div className="bg-gradient-to-br from-amber-500/20 to-amber-600/10 rounded-2xl p-6 border border-amber-400/20">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-amber-200 text-sm">Response Rate</p>
              <p className="text-3xl font-bold text-white mt-1">{analyticsData?.responseRate || 0}%</p>
            </div>
            <div className="w-12 h-12 bg-amber-500/20 rounded-xl flex items-center justify-center">
              <Users className="w-6 h-6 text-amber-400" />
            </div>
          </div>
          <div className="mt-4 h-2 bg-white/10 rounded-full overflow-hidden">
            <div className="h-full bg-amber-400 rounded-full" style={{ width: `${analyticsData?.responseRate || 0}%` }} />
          </div>
        </div>

        <div className="bg-gradient-to-br from-purple-500/20 to-purple-600/10 rounded-2xl p-6 border border-purple-400/20">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-purple-200 text-sm">NPS Score</p>
              <p className="text-3xl font-bold text-white mt-1">{analyticsData?.npsScore >= 0 ? '+' : ''}{analyticsData?.npsScore || 0}</p>
            </div>
            <div className="w-12 h-12 bg-purple-500/20 rounded-xl flex items-center justify-center">
              <TrendingUp className="w-6 h-6 text-purple-400" />
            </div>
          </div>
          <div className="mt-4 text-xs text-white/40">
            {analyticsData?.npsScore >= 50 ? 'Excellent' : analyticsData?.npsScore >= 30 ? 'Great' : analyticsData?.npsScore >= 0 ? 'Good' : 'Needs improvement'}
          </div>
        </div>
      </div>

      {/* Charts Section - Real Data */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Score Trend Chart */}
        <div className="bg-white/5 backdrop-blur-sm rounded-2xl p-6 border border-white/10">
          <h3 className="text-white font-semibold mb-4">Satisfaction Trend</h3>
          {trendData.length > 0 ? (
            <div className="h-48 flex items-end justify-between gap-2">
              {trendData.map((item) => (
                <div key={item.month} className="flex-1 flex flex-col items-center gap-2">
                  <span className="text-white/60 text-xs">{item.avgScore}</span>
                  <div
                    className="w-full bg-gradient-to-t from-cyan-500 to-cyan-300 rounded-t-lg transition-all hover:from-cyan-400 hover:to-cyan-200"
                    style={{ height: `${(item.avgScore / 5) * 100}%` }}
                  />
                  <span className="text-white/40 text-xs truncate w-full text-center">{item.month.split(' ')[0]}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="h-48 flex items-center justify-center text-white/30 text-sm">No trend data available yet</div>
          )}
        </div>

        {/* Survey Type Distribution */}
        <div className="bg-white/5 backdrop-blur-sm rounded-2xl p-6 border border-white/10">
          <h3 className="text-white font-semibold mb-4">Survey Distribution</h3>
          {surveyTypeDistribution.length > 0 ? (
            <div className="space-y-4">
              {surveyTypeDistribution.map((item, idx) => (
                <div key={item.type} className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-white/70">{item.type}</span>
                    <span className="text-white font-medium">{item.count}</span>
                  </div>
                  <div className="h-2 bg-white/10 rounded-full overflow-hidden">
                    <div
                      className={`h-full ${distColors[idx % distColors.length]} rounded-full transition-all`}
                      style={{ width: `${(item.count / maxDistCount) * 100}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="h-48 flex items-center justify-center text-white/30 text-sm">No distribution data available yet</div>
          )}
        </div>
      </div>

      {/* AI-Powered Insights Panel */}
      <div className="bg-gradient-to-br from-purple-500/10 to-indigo-600/10 backdrop-blur-sm rounded-2xl p-6 border border-purple-400/20">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-white font-semibold flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-purple-400" />
            AI-Powered Insights
          </h3>
          <button
            onClick={handleGenerateInsights}
            disabled={aiLoading}
            className="px-5 py-2.5 bg-gradient-to-r from-purple-500 to-indigo-600 text-white font-semibold rounded-xl hover:from-purple-400 hover:to-indigo-500 transition-all flex items-center gap-2 shadow-lg shadow-purple-500/30 disabled:opacity-50 disabled:cursor-not-allowed text-sm"
          >
            {aiLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Analyzing...
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                Generate Insights
              </>
            )}
          </button>
        </div>

        {aiError && (
          <div className="bg-red-500/20 border border-red-400/30 rounded-xl p-4 flex items-center gap-3 mb-4">
            <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0" />
            <p className="text-red-300 text-sm">{aiError}</p>
          </div>
        )}

        {aiInsights ? (
          <div className="bg-white/5 rounded-xl p-6 border border-white/10 max-h-[500px] overflow-y-auto">
            <div className="prose prose-invert prose-sm max-w-none">
              {aiInsights.split('\n').map((line, i) => {
                if (line.startsWith('## ')) return <h2 key={i} className="text-lg font-bold text-white mt-4 mb-2">{line.replace('## ', '')}</h2>;
                if (line.startsWith('### ')) return <h3 key={i} className="text-base font-semibold text-cyan-300 mt-3 mb-1">{line.replace('### ', '')}</h3>;
                if (line.startsWith('**') && line.endsWith('**')) return <h3 key={i} className="text-base font-semibold text-cyan-300 mt-3 mb-1">{line.replace(/\*\*/g, '')}</h3>;
                if (line.startsWith('- ') || line.startsWith('* ')) return <p key={i} className="text-white/80 text-sm ml-4 mb-1 flex items-start gap-2"><span className="text-cyan-400 mt-0.5">•</span><span>{line.slice(2)}</span></p>;
                if (line.trim() === '') return <div key={i} className="h-2" />;
                return <p key={i} className="text-white/70 text-sm mb-2">{line}</p>;
              })}
            </div>
          </div>
        ) : !aiLoading ? (
          <div className="bg-white/5 rounded-xl p-8 border border-white/10 text-center">
            <Sparkles className="w-10 h-10 text-purple-400/40 mx-auto mb-3" />
            <p className="text-white/40 text-sm">Click "Generate Insights" to analyze your CSAT data with Gemini AI</p>
            <p className="text-white/25 text-xs mt-1">Powered by Gemini 2.0 Flash Lite</p>
          </div>
        ) : null}
      </div>

      {/* Vertical Performance - Real Data */}
      {verticalData.length > 0 && (
        <div className="bg-white/5 backdrop-blur-sm rounded-2xl p-6 border border-white/10">
          <h3 className="text-white font-semibold mb-6">Performance by Vertical</h3>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2">
              <div className="h-72 flex items-end justify-between gap-3 px-4 pb-2">
                {verticalData.map((v) => (
                  <div
                    key={v.name}
                    onClick={() => handleVerticalClick(v.name)}
                    title={`${v.name} — Score: ${v.score}, Surveys: ${v.surveys}`}
                    className="flex-1 flex flex-col items-center cursor-pointer group transition-all"
                  >
                    <span className="text-white font-bold text-sm mb-1">{v.score || '-'}</span>
                    <span className="text-white/50 text-xs mb-2">{v.surveys} surveys</span>
                    <div className="w-full relative" style={{ height: `${((v.score || 0) / 5) * 180}px`, minHeight: '10px' }}>
                      <div
                        className={`w-full h-full rounded-t-lg transition-all duration-300 ${
                          selectedVertical === v.name
                            ? 'bg-cyan-400 shadow-lg shadow-cyan-500/40'
                            : 'bg-gradient-to-t from-cyan-600 to-cyan-400 group-hover:from-cyan-500 group-hover:to-cyan-300'
                        }`}
                      />
                    </div>
                    <div
                      style={{ color: '#000000' }}
                      className={`mt-2 px-3 py-1.5 rounded text-xs font-bold text-center transition-all ${
                        selectedVertical === v.name
                          ? 'bg-cyan-400 shadow-md'
                          : 'bg-white shadow-sm group-hover:bg-gray-100'
                      }`}
                    >
                      {v.name}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-sm">
              <h4 className="text-black font-semibold text-sm mb-3 uppercase tracking-wider">All Verticals</h4>
              <div className="space-y-1 max-h-64 overflow-y-auto">
                {verticalData.map((v) => (
                  <button
                    key={v.name}
                    onClick={() => handleVerticalClick(v.name)}
                    className={`w-full text-left px-3 py-2.5 rounded-lg transition-all flex items-center justify-between ${
                      selectedVertical === v.name
                        ? 'bg-cyan-50 border border-cyan-400'
                        : 'hover:bg-gray-100 border border-transparent'
                    }`}
                  >
                    <span style={{ color: '#000000' }} className="font-medium text-sm">{v.name}</span>
                    <div className="flex items-center gap-2">
                      <div className="flex items-center gap-0.5">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <Star key={star} size={10} className={star <= Math.round(v.score) ? 'fill-amber-400 text-amber-400' : 'text-gray-300'} />
                        ))}
                      </div>
                      <span style={{ color: '#000000' }} className="text-xs font-semibold bg-gray-100 px-2 py-0.5 rounded">{v.score}</span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Accounts Section */}
      {selectedVertical && (
        <div className="bg-white/5 backdrop-blur-sm rounded-2xl p-6 border border-white/10">
          <h3 className="text-white font-semibold mb-4 flex items-center gap-2">
            <Building2 className="w-5 h-5 text-cyan-400" />
            Accounts in <span className="text-cyan-400">{selectedVertical}</span>
          </h3>

          {isLoadingAccounts ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="w-6 h-6 text-cyan-400 animate-spin" />
              <span className="ml-2 text-white/60">Loading accounts from Customer_Details...</span>
            </div>
          ) : verticalAccounts.length === 0 ? (
            <p className="text-white/50 text-center py-8">No accounts found for {selectedVertical}.</p>
          ) : (
            <div className="bg-white/5 rounded-xl border border-white/10 overflow-hidden">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-white/10">
                    <th className="px-4 py-3 text-left text-xs font-semibold text-white/50 uppercase">Account</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-white/50 uppercase">Project</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-white/50 uppercase">Customer</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-white/50 uppercase">Email</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-white/50 uppercase">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {verticalAccounts.map((acc, idx) => (
                    <tr key={acc.id || acc.customerId || idx}
                      className={`border-b border-white/5 hover:bg-white/5 transition-colors cursor-pointer ${selectedAccount?.id === acc.id ? 'bg-cyan-500/10 border-l-2 border-l-cyan-400' : ''}`}
                      onClick={() => handleAccountSelect(acc)}>
                      <td className="px-4 py-3 text-white font-medium">{acc.account || acc.company}</td>
                      <td className="px-4 py-3 text-white/70 text-sm">{acc.projectName || 'N/A'}</td>
                      <td className="px-4 py-3 text-white/70 text-sm">{acc.customerName || 'N/A'}</td>
                      <td className="px-4 py-3 text-cyan-300 text-sm">{acc.customerEmail || 'N/A'}</td>
                      <td className="px-4 py-3">
                        <button onClick={(e) => { e.stopPropagation(); handleAccountSelect(acc); }}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${selectedAccount?.id === acc.id ? 'bg-cyan-500 text-white' : 'bg-cyan-500/10 border border-cyan-400/30 text-cyan-400 hover:bg-cyan-500/20'}`}>
                          {selectedAccount?.id === acc.id ? 'Selected' : 'Select'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Account Detail Form */}
      {selectedAccount && (
        <div className="bg-white/5 backdrop-blur-sm rounded-2xl p-6 border border-white/10">
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-white font-semibold flex items-center gap-2">
              <Edit3 className="w-5 h-5 text-emerald-400" />
              Account Details — {selectedAccount.account || selectedAccount.company}
            </h3>
            {formSaved && (
              <span className="flex items-center gap-1 text-emerald-400 text-sm bg-emerald-500/10 px-3 py-1 rounded-lg">
                <CheckCircle className="w-4 h-4" />
                Changes saved locally
              </span>
            )}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[
              { label: 'Project Name', field: 'projectName', icon: Briefcase, type: 'text' },
              { label: 'Project Manager', field: 'projectManager', icon: User, type: 'text' },
              { label: 'Delivery Lead Name', field: 'deliveryLeadName', icon: User, type: 'text' },
              { label: 'Customer Name', field: 'customerName', icon: User, type: 'text' },
              { label: 'Customer Role', field: 'customerRole', icon: Briefcase, type: 'text' },
              { label: 'Customer Email', field: 'customerEmail', icon: Mail, type: 'email' },
              { label: 'Phone Number', field: 'phoneNumber', icon: Phone, type: 'tel' },
            ].map(({ label, field, icon: Icon, type }) => (
              <div key={field}>
                <label className="block text-blue-200 text-sm font-medium mb-2 flex items-center gap-2">
                  <Icon className="w-4 h-4 text-cyan-400" />
                  {label}
                </label>
                <input type={type} value={accountForm[field]}
                  onChange={(e) => handleFormChange(field, e.target.value)}
                  className="w-full bg-white/5 border border-white/20 rounded-xl px-4 py-3 text-white placeholder-white/30 focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20 transition-all"
                  placeholder={`Enter ${label.toLowerCase()}`} />
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between mt-6 pt-4 border-t border-white/10">
            <button onClick={handleSaveForm} className="px-6 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-semibold rounded-xl hover:from-emerald-400 hover:to-teal-500 transition-all flex items-center gap-2 shadow-lg shadow-emerald-500/30">
              <Save className="w-4 h-4" /> Save Changes
            </button>
            <button onClick={handleContinue} className="px-8 py-2.5 bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-semibold rounded-xl hover:from-cyan-400 hover:to-blue-500 transition-all flex items-center gap-2 shadow-lg shadow-cyan-500/30">
              Continue <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Survey Type Selection & Send */}
      {showSurveyStep && selectedAccount && (
        <div className="bg-white/5 backdrop-blur-sm rounded-2xl p-6 border border-white/10">
          <h3 className="text-white font-semibold mb-6 flex items-center gap-2">
            <Send className="w-5 h-5 text-cyan-400" />
            Select Survey Type &amp; Send
          </h3>
          {surveySuccess && (
            <div className="bg-emerald-500/20 border border-emerald-400/30 rounded-xl p-4 flex items-center gap-3 mb-6">
              <CheckCircle className="w-6 h-6 text-emerald-400" />
              <div>
                <p className="text-emerald-300 font-medium">CSAT submitted and stored successfully!</p>
                <p className="text-emerald-200/70 text-sm">Email sent to {accountForm.customerEmail}</p>
              </div>
            </div>
          )}
          {surveyError && (
            <div className="bg-red-500/20 border border-red-400/30 rounded-xl p-4 flex items-center gap-3 mb-6">
              <AlertCircle className="w-6 h-6 text-red-400" />
              <p className="text-red-300">{surveyError}</p>
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-blue-200 text-sm font-medium mb-2">Survey Type *</label>
              <select value={surveyType} onChange={(e) => setSurveyType(e.target.value)} style={{ color: '#000000' }}
                className="w-full bg-white border border-gray-300 rounded-xl px-4 py-3 text-black font-medium focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20 transition-all">
                <option value="" style={{ color: '#000000' }}>-- Select Survey Type --</option>
                <option value="Common (Dev,Support)" style={{ color: '#000000' }}>Common (Dev, Support)</option>
                <option value="CXO/CTO" style={{ color: '#000000' }}>CXO/CTO</option>
                <option value="Staff Augmentation" style={{ color: '#000000' }}>Staff Augmentation</option>
                <option value="Dell Solutions" style={{ color: '#000000' }}>Dell Solutions</option>
              </select>
            </div>
            <div>
              <label className="block text-blue-200 text-sm font-medium mb-2">CSAT Quarter</label>
              <select value={csatQuarter} onChange={(e) => setCsatQuarter(e.target.value)} style={{ color: '#000000' }}
                className="w-full bg-white border border-gray-300 rounded-xl px-4 py-3 text-black font-medium focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20 transition-all">
                {analyticsQuarters.map((q) => (<option key={q} value={q} style={{ color: '#000000' }}>{q}</option>))}
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="block text-blue-200 text-sm font-medium mb-2">CC Email (Optional)</label>
              <input type="email" value={ccEmail} onChange={(e) => setCcEmail(e.target.value)} placeholder="cc@company.com"
                className="w-full bg-white/5 border border-white/20 rounded-xl px-4 py-3 text-white placeholder-white/30 focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20 transition-all" />
            </div>
          </div>
          <div className="flex items-center justify-end mt-6 pt-4 border-t border-white/10">
            <button onClick={handleSendSurvey} disabled={isSendingSurvey || surveySuccess || !surveyType}
              className="px-8 py-3 bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-semibold rounded-xl hover:from-emerald-400 hover:to-teal-500 transition-all flex items-center gap-2 shadow-lg shadow-emerald-500/30 disabled:opacity-50 disabled:cursor-not-allowed">
              {isSendingSurvey ? (<><Loader2 className="w-4 h-4 animate-spin" /> Sending...</>) :
               surveySuccess ? (<><CheckCircle className="w-4 h-4" /> Sent!</>) :
               (<><Send className="w-4 h-4" /> Send Survey</>)}
            </button>
          </div>
        </div>
      )}
      <SuccessPopup isVisible={showSuccessPopup} onClose={() => setShowSuccessPopup(false)} />
    </div>
  );
};

// ============================================================
// Admin Portal Component
// ============================================================
const AdminPortal = () => {
  const [adminCustomers, setAdminCustomers] = useState([]);
  const [adminLoading, setAdminLoading] = useState(true);
  const [adminError, setAdminError] = useState(null);
  const [adminSearch, setAdminSearch] = useState('');
  const [adminPage, setAdminPage] = useState(1);
  const ADMIN_PAGE_SIZE = 20;

  // Add Customer Modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [addForm, setAddForm] = useState({
    vertical: '', account: '', projectName: '', projectManager: '', deliveryLead: '',
    customerName: '', customerEmail: '', customerRole: '', workType: '', offering: '',
    bookingQuarter: '', dealOwner: '', revenueQuality: '', amount: '',
  });
  const [addLoading, setAddLoading] = useState(false);
  const [addError, setAddError] = useState(null);

  // Edit Customer Modal
  const [showEditModal, setShowEditModal] = useState(false);
  const [editCustomer, setEditCustomer] = useState(null);
  const [editForm, setEditForm] = useState({});
  const [editLoading, setEditLoading] = useState(false);
  const [editError, setEditError] = useState(null);

  // Archive confirmation
  const [showArchiveConfirm, setShowArchiveConfirm] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState(null);
  const [archiveLoading, setArchiveLoading] = useState(false);

  // CSV Upload
  const [csvFile, setCsvFile] = useState(null);
  const [csvPreview, setCsvPreview] = useState([]);
  const [csvUploading, setCsvUploading] = useState(false);
  const [csvResult, setCsvResult] = useState(null);
  const [dragOver, setDragOver] = useState(false);

  const fetchAdminCustomers = useCallback(async () => {
    setAdminLoading(true);
    setAdminError(null);
    try {
      const res = await fetch(API_CONFIG.ADMIN_CUSTOMERS_URL);
      const json = await res.json();
      if (json.success) setAdminCustomers(json.data || []);
      else setAdminError(json.error || 'Failed to load customers');
    } catch (err) {
      setAdminError('Failed to load customer data');
    } finally {
      setAdminLoading(false);
    }
  }, []);

  useEffect(() => { fetchAdminCustomers(); }, [fetchAdminCustomers]);

  // Filtered & paginated data
  const filteredAdmin = adminCustomers.filter(c => {
    if (!adminSearch) return true;
    const q = adminSearch.toLowerCase();
    return (c.customerName || '').toLowerCase().includes(q) ||
      (c.customerEmail || '').toLowerCase().includes(q) ||
      (c.account || '').toLowerCase().includes(q) ||
      (c.projectName || '').toLowerCase().includes(q) ||
      (c.vertical || '').toLowerCase().includes(q);
  });
  const totalPages = Math.ceil(filteredAdmin.length / ADMIN_PAGE_SIZE);
  const paginatedAdmin = filteredAdmin.slice((adminPage - 1) * ADMIN_PAGE_SIZE, adminPage * ADMIN_PAGE_SIZE);

  // Add Customer
  const handleAddCustomer = async () => {
    if (!addForm.customerName || !addForm.customerEmail || !addForm.projectName) {
      setAddError('Customer Name, Email, and Project Name are required');
      return;
    }
    setAddLoading(true);
    setAddError(null);
    try {
      const res = await fetch(API_CONFIG.ADMIN_CUSTOMER_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(addForm),
      });
      const json = await res.json();
      if (json.success) {
        setShowAddModal(false);
        setAddForm({ vertical: '', account: '', projectName: '', projectManager: '', deliveryLead: '', customerName: '', customerEmail: '', customerRole: '', workType: '', offering: '', bookingQuarter: '', dealOwner: '', revenueQuality: '', amount: '' });
        fetchAdminCustomers();
      } else {
        setAddError(json.error || 'Failed to add customer');
      }
    } catch (err) {
      setAddError('Network error');
    } finally {
      setAddLoading(false);
    }
  };

  // Edit Customer
  const openEditModal = (customer) => {
    setEditCustomer(customer);
    setEditForm({
      vertical: customer.vertical, account: customer.account, projectName: customer.projectName,
      projectManager: customer.projectManager, deliveryLead: customer.deliveryLead,
      customerName: customer.customerName, customerEmail: customer.customerEmail,
      customerRole: customer.customerRole, workType: customer.workType, offering: customer.offering,
      bookingQuarter: customer.bookingQuarter, dealOwner: customer.dealOwner,
      revenueQuality: customer.revenueQuality, amount: customer.amount,
    });
    setEditError(null);
    setShowEditModal(true);
  };

  const handleEditCustomer = async () => {
    if (!editCustomer?.recordId) { setEditError('No record ID'); return; }
    setEditLoading(true);
    setEditError(null);
    try {
      const res = await fetch(`${API_CONFIG.ADMIN_CUSTOMER_URL}/${encodeURIComponent(editCustomer.recordId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editForm),
      });
      const json = await res.json();
      if (json.success) {
        setShowEditModal(false);
        fetchAdminCustomers();
      } else {
        setEditError(json.error || 'Failed to update');
      }
    } catch (err) {
      setEditError('Network error');
    } finally {
      setEditLoading(false);
    }
  };

  // Archive Customer
  const handleArchive = async () => {
    if (!archiveTarget?.recordId) return;
    setArchiveLoading(true);
    try {
      const res = await fetch(`${API_CONFIG.ADMIN_CUSTOMER_URL}/${encodeURIComponent(archiveTarget.recordId)}`, { method: 'DELETE' });
      const json = await res.json();
      if (json.success) {
        setShowArchiveConfirm(false);
        setArchiveTarget(null);
        fetchAdminCustomers();
      }
    } catch (err) {
      console.error('Archive error:', err);
    } finally {
      setArchiveLoading(false);
    }
  };

  // CSV Upload
  const handleCsvSelect = (file) => {
    if (!file || !file.name.endsWith('.csv')) return;
    setCsvFile(file);
    setCsvResult(null);
    // Read preview
    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target.result;
      const lines = text.split('\n').filter(l => l.trim());
      const headers = lines[0]?.split(',').map(h => h.trim());
      const preview = lines.slice(1, 6).map(line => {
        const vals = line.split(',');
        const obj = {};
        headers.forEach((h, i) => { obj[h] = (vals[i] || '').trim(); });
        return obj;
      });
      setCsvPreview(preview);
    };
    reader.readAsText(file);
  };

  const handleCsvUpload = async () => {
    if (!csvFile) return;
    setCsvUploading(true);
    setCsvResult(null);
    try {
      const formData = new FormData();
      formData.append('file', csvFile);
      const res = await fetch(API_CONFIG.ADMIN_UPLOAD_URL, { method: 'POST', body: formData });
      const json = await res.json();
      setCsvResult(json);
      if (json.success) {
        setCsvFile(null);
        setCsvPreview([]);
        fetchAdminCustomers();
      }
    } catch (err) {
      setCsvResult({ success: false, error: 'Upload failed' });
    } finally {
      setCsvUploading(false);
    }
  };

  // Render form fields helper
  const renderFormField = (label, field, form, setForm, required = false) => (
    <div key={field}>
      <label className="block text-blue-200 text-sm font-medium mb-1">{label}{required && ' *'}</label>
      <input
        type={field.includes('email') || field.includes('Email') ? 'email' : 'text'}
        value={form[field] || ''}
        onChange={(e) => setForm({ ...form, [field]: e.target.value })}
        className="w-full bg-white/5 border border-white/20 rounded-xl px-4 py-2.5 text-white placeholder-white/30 focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20 transition-all text-sm"
        placeholder={label}
      />
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold text-white flex items-center gap-3">
          <Shield className="w-7 h-7 text-cyan-400" />
          Admin Portal
          <span className="text-base font-normal text-white/40">({filteredAdmin.length} records)</span>
        </h2>
        <div className="flex items-center gap-3">
          <button onClick={() => { setShowAddModal(true); setAddError(null); }}
            className="flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-semibold rounded-xl hover:from-emerald-400 hover:to-teal-500 transition-all shadow-lg shadow-emerald-500/30">
            <Plus className="w-4 h-4" /> Add Customer
          </button>
          <button onClick={fetchAdminCustomers} disabled={adminLoading}
            className="flex items-center gap-2 px-4 py-2.5 bg-white/5 border border-white/10 text-white/60 rounded-xl hover:text-white hover:border-white/30 transition-all">
            <RefreshCw className={`w-4 h-4 ${adminLoading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>
      </div>

      {/* Search */}
      <div className="relative max-w-lg">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-white/40" />
        <input type="text" placeholder="Search customers, accounts, projects..."
          value={adminSearch} onChange={(e) => { setAdminSearch(e.target.value); setAdminPage(1); }}
          className="w-full bg-white/5 border border-white/10 rounded-xl pl-12 pr-4 py-3 text-white placeholder-white/40 focus:outline-none focus:border-cyan-400/50 focus:ring-2 focus:ring-cyan-400/20 transition-all" />
      </div>

      {/* Customer Data Table */}
      <div className="bg-white/5 backdrop-blur-sm rounded-2xl border border-white/10 overflow-hidden">
        {adminLoading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="w-8 h-8 text-cyan-400 animate-spin" />
            <span className="ml-3 text-white/60">Loading customers...</span>
          </div>
        ) : adminError ? (
          <div className="flex flex-col items-center justify-center py-16">
            <AlertCircle className="w-10 h-10 text-red-400 mb-3" />
            <p className="text-red-300">{adminError}</p>
            <button onClick={fetchAdminCustomers} className="mt-3 text-cyan-400 hover:text-cyan-300 text-sm underline">Retry</button>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-white/10 bg-white/[0.02]">
                    <th className="py-3 px-4 text-white/50 text-xs font-semibold uppercase">#</th>
                    <th className="py-3 px-4 text-white/50 text-xs font-semibold uppercase">Record ID</th>
                    <th className="py-3 px-4 text-white/50 text-xs font-semibold uppercase">Vertical</th>
                    <th className="py-3 px-4 text-white/50 text-xs font-semibold uppercase">Account</th>
                    <th className="py-3 px-4 text-white/50 text-xs font-semibold uppercase">Project</th>
                    <th className="py-3 px-4 text-white/50 text-xs font-semibold uppercase">Customer</th>
                    <th className="py-3 px-4 text-white/50 text-xs font-semibold uppercase">Email</th>
                    <th className="py-3 px-4 text-white/50 text-xs font-semibold uppercase">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedAdmin.map((c, idx) => (
                    <tr key={c.recordId || idx} className="border-b border-white/5 hover:bg-white/5 transition-colors">
                      <td className="py-3 px-4 text-white/40 text-sm">{(adminPage - 1) * ADMIN_PAGE_SIZE + idx + 1}</td>
                      <td className="py-3 px-4 text-cyan-300 text-sm font-mono">{c.recordId || '-'}</td>
                      <td className="py-3 px-4 text-white/70 text-sm">{c.vertical || '-'}</td>
                      <td className="py-3 px-4 text-white font-medium text-sm">{c.account || '-'}</td>
                      <td className="py-3 px-4 text-white/70 text-sm">{c.projectName || '-'}</td>
                      <td className="py-3 px-4 text-white/80 text-sm">{c.customerName || '-'}</td>
                      <td className="py-3 px-4 text-cyan-300 text-sm">{c.customerEmail || '-'}</td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <button onClick={() => openEditModal(c)}
                            className="px-3 py-1.5 bg-blue-500/10 border border-blue-400/30 text-blue-400 rounded-lg text-xs font-medium hover:bg-blue-500/20 transition-all flex items-center gap-1">
                            <Edit3 className="w-3 h-3" /> Edit
                          </button>
                          <button onClick={() => { setArchiveTarget(c); setShowArchiveConfirm(true); }}
                            className="px-3 py-1.5 bg-red-500/10 border border-red-400/30 text-red-400 rounded-lg text-xs font-medium hover:bg-red-500/20 transition-all flex items-center gap-1">
                            <Trash2 className="w-3 h-3" /> Archive
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between px-6 py-4 border-t border-white/10">
                <span className="text-white/40 text-sm">Page {adminPage} of {totalPages}</span>
                <div className="flex items-center gap-2">
                  <button onClick={() => setAdminPage(Math.max(1, adminPage - 1))} disabled={adminPage === 1}
                    className="px-3 py-1.5 bg-white/5 border border-white/10 text-white/60 rounded-lg text-sm disabled:opacity-30 hover:bg-white/10 transition-all">Prev</button>
                  <button onClick={() => setAdminPage(Math.min(totalPages, adminPage + 1))} disabled={adminPage === totalPages}
                    className="px-3 py-1.5 bg-white/5 border border-white/10 text-white/60 rounded-lg text-sm disabled:opacity-30 hover:bg-white/10 transition-all">Next</button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* CSV Upload Section */}
      <div className="bg-white/5 backdrop-blur-sm rounded-2xl p-6 border border-white/10">
        <h3 className="text-white font-semibold mb-4 flex items-center gap-2">
          <Upload className="w-5 h-5 text-cyan-400" />
          CSV Upload
        </h3>
        <div
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => { e.preventDefault(); setDragOver(false); handleCsvSelect(e.dataTransfer.files[0]); }}
          className={`border-2 border-dashed rounded-xl p-8 text-center transition-all ${
            dragOver ? 'border-cyan-400 bg-cyan-500/10' : 'border-white/20 hover:border-white/40'
          }`}
        >
          {csvFile ? (
            <div>
              <FileText className="w-10 h-10 text-cyan-400 mx-auto mb-3" />
              <p className="text-white font-medium">{csvFile.name}</p>
              <p className="text-white/40 text-sm">{(csvFile.size / 1024).toFixed(1)} KB</p>
            </div>
          ) : (
            <>
              <Upload className="w-10 h-10 text-white/30 mx-auto mb-3" />
              <p className="text-white/50 text-sm mb-2">Drag and drop a CSV file here, or click to select</p>
              <input type="file" accept=".csv" onChange={(e) => handleCsvSelect(e.target.files[0])}
                className="hidden" id="csv-upload" />
              <label htmlFor="csv-upload"
                className="inline-block px-4 py-2 bg-cyan-500/20 border border-cyan-400/30 text-cyan-300 rounded-lg text-sm cursor-pointer hover:bg-cyan-500/30 transition-all">
                Choose File
              </label>
            </>
          )}
        </div>

        {/* CSV Preview */}
        {csvPreview.length > 0 && (
          <div className="mt-4">
            <h4 className="text-white/60 text-sm mb-2">Preview (first {csvPreview.length} rows):</h4>
            <div className="overflow-x-auto bg-white/5 rounded-lg border border-white/10">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/10">
                    {Object.keys(csvPreview[0]).map(h => (
                      <th key={h} className="py-2 px-3 text-white/50">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {csvPreview.map((row, i) => (
                    <tr key={i} className="border-b border-white/5">
                      {Object.values(row).map((v, j) => (
                        <td key={j} className="py-2 px-3 text-white/70 truncate max-w-[150px]">{v}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {csvFile && (
          <div className="flex items-center gap-3 mt-4">
            <button onClick={handleCsvUpload} disabled={csvUploading}
              className="px-6 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-semibold rounded-xl hover:from-emerald-400 hover:to-teal-500 transition-all flex items-center gap-2 shadow-lg shadow-emerald-500/30 disabled:opacity-50">
              {csvUploading ? (<><Loader2 className="w-4 h-4 animate-spin" /> Uploading...</>) : (<><Upload className="w-4 h-4" /> Upload to BigQuery</>)}
            </button>
            <button onClick={() => { setCsvFile(null); setCsvPreview([]); setCsvResult(null); }}
              className="px-4 py-2.5 text-white/50 hover:text-white text-sm transition-colors">Cancel</button>
          </div>
        )}

        {csvResult && (
          <div className={`mt-4 p-4 rounded-xl flex items-center gap-3 ${
            csvResult.success ? 'bg-emerald-500/20 border border-emerald-400/30' : 'bg-red-500/20 border border-red-400/30'
          }`}>
            {csvResult.success ? <CheckCircle className="w-5 h-5 text-emerald-400" /> : <AlertCircle className="w-5 h-5 text-red-400" />}
            <p className={csvResult.success ? 'text-emerald-300 text-sm' : 'text-red-300 text-sm'}>
              {csvResult.message || csvResult.error}
            </p>
          </div>
        )}
      </div>

      {/* Add Customer Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-gradient-to-br from-slate-900 to-slate-800 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-hidden border border-white/10 shadow-2xl">
            <div className="px-6 py-5 border-b border-white/10 flex items-center justify-between">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <Plus className="w-5 h-5 text-emerald-400" /> Add New Customer
              </h3>
              <button onClick={() => setShowAddModal(false)} className="text-white/40 hover:text-white"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-6 overflow-y-auto max-h-[60vh]">
              {addError && (
                <div className="bg-red-500/20 border border-red-400/30 rounded-xl p-3 mb-4 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-red-400" />
                  <p className="text-red-300 text-sm">{addError}</p>
                </div>
              )}
              <div className="grid grid-cols-2 gap-4">
                {renderFormField('Customer Name', 'customerName', addForm, setAddForm, true)}
                {renderFormField('Customer Email', 'customerEmail', addForm, setAddForm, true)}
                {renderFormField('Project Name', 'projectName', addForm, setAddForm, true)}
                {renderFormField('Customer Role', 'customerRole', addForm, setAddForm)}
                {renderFormField('Vertical', 'vertical', addForm, setAddForm)}
                {renderFormField('Account', 'account', addForm, setAddForm)}
                {renderFormField('Project Manager', 'projectManager', addForm, setAddForm)}
                {renderFormField('Delivery Lead', 'deliveryLead', addForm, setAddForm)}
                {renderFormField('Work Type', 'workType', addForm, setAddForm)}
                {renderFormField('Offering', 'offering', addForm, setAddForm)}
                {renderFormField('Booking Quarter', 'bookingQuarter', addForm, setAddForm)}
                {renderFormField('Deal Owner', 'dealOwner', addForm, setAddForm)}
              </div>
            </div>
            <div className="px-6 py-4 border-t border-white/10 flex items-center justify-end gap-3">
              <button onClick={() => setShowAddModal(false)} className="px-4 py-2.5 text-white/60 hover:text-white text-sm">Cancel</button>
              <button onClick={handleAddCustomer} disabled={addLoading}
                className="px-6 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-semibold rounded-xl hover:from-emerald-400 hover:to-teal-500 transition-all flex items-center gap-2 disabled:opacity-50">
                {addLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                {addLoading ? 'Adding...' : 'Add Customer'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Customer Modal */}
      {showEditModal && editCustomer && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-gradient-to-br from-slate-900 to-slate-800 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-hidden border border-white/10 shadow-2xl">
            <div className="px-6 py-5 border-b border-white/10 flex items-center justify-between">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <Edit3 className="w-5 h-5 text-blue-400" /> Edit Customer — {editCustomer.recordId}
              </h3>
              <button onClick={() => setShowEditModal(false)} className="text-white/40 hover:text-white"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-6 overflow-y-auto max-h-[60vh]">
              {editError && (
                <div className="bg-red-500/20 border border-red-400/30 rounded-xl p-3 mb-4 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-red-400" />
                  <p className="text-red-300 text-sm">{editError}</p>
                </div>
              )}
              <div className="grid grid-cols-2 gap-4">
                {renderFormField('Customer Name', 'customerName', editForm, setEditForm, true)}
                {renderFormField('Customer Email', 'customerEmail', editForm, setEditForm, true)}
                {renderFormField('Project Name', 'projectName', editForm, setEditForm, true)}
                {renderFormField('Customer Role', 'customerRole', editForm, setEditForm)}
                {renderFormField('Vertical', 'vertical', editForm, setEditForm)}
                {renderFormField('Account', 'account', editForm, setEditForm)}
                {renderFormField('Project Manager', 'projectManager', editForm, setEditForm)}
                {renderFormField('Delivery Lead', 'deliveryLead', editForm, setEditForm)}
                {renderFormField('Work Type', 'workType', editForm, setEditForm)}
                {renderFormField('Offering', 'offering', editForm, setEditForm)}
                {renderFormField('Booking Quarter', 'bookingQuarter', editForm, setEditForm)}
                {renderFormField('Deal Owner', 'dealOwner', editForm, setEditForm)}
              </div>
            </div>
            <div className="px-6 py-4 border-t border-white/10 flex items-center justify-end gap-3">
              <button onClick={() => setShowEditModal(false)} className="px-4 py-2.5 text-white/60 hover:text-white text-sm">Cancel</button>
              <button onClick={handleEditCustomer} disabled={editLoading}
                className="px-6 py-2.5 bg-gradient-to-r from-blue-500 to-indigo-600 text-white font-semibold rounded-xl hover:from-blue-400 hover:to-indigo-500 transition-all flex items-center gap-2 disabled:opacity-50">
                {editLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                {editLoading ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Archive Confirmation */}
      {showArchiveConfirm && archiveTarget && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-gradient-to-br from-slate-900 to-slate-800 rounded-2xl w-full max-w-md border border-white/10 shadow-2xl p-8 text-center">
            <div className="w-16 h-16 bg-red-500/20 rounded-full flex items-center justify-center mx-auto mb-4">
              <Trash2 className="w-8 h-8 text-red-400" />
            </div>
            <h3 className="text-xl font-bold text-white mb-2">Archive Customer?</h3>
            <p className="text-white/50 text-sm mb-6">
              This will remove <strong className="text-white">{archiveTarget.customerName}</strong> ({archiveTarget.recordId}) from Customer_Details. This action cannot be undone.
            </p>
            <div className="flex items-center justify-center gap-3">
              <button onClick={() => { setShowArchiveConfirm(false); setArchiveTarget(null); }}
                className="px-5 py-2.5 bg-white/5 border border-white/10 text-white/60 rounded-xl hover:text-white transition-all">Cancel</button>
              <button onClick={handleArchive} disabled={archiveLoading}
                className="px-5 py-2.5 bg-red-500 text-white font-semibold rounded-xl hover:bg-red-400 transition-all flex items-center gap-2 disabled:opacity-50">
                {archiveLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                {archiveLoading ? 'Archiving...' : 'Archive'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// Main Application Component
export default function MastechCSATApp() {
  const [activeTab, setActiveTab] = useState('projects');
  const [feedbackSubTab, setFeedbackSubTab] = useState('sent');
  const [showAddFeedback, setShowAddFeedback] = useState(false);
  const [showSurveyForm, setShowSurveyForm] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState(null);

  // New state for customer management
  const [showCustomerDetail, setShowCustomerDetail] = useState(false);
  const [customerToView, setCustomerToView] = useState(null);
  const [customers, setCustomers] = useState([]);

  // Vertical Filter state (persisted in localStorage)
  const [showFilterModal, setShowFilterModal] = useState(false);
  const [activeFilters, setActiveFilters] = useState(() => {
    try {
      const saved = localStorage.getItem('csatDashboardFilters');
      return saved ? JSON.parse(saved) : { verticals: [], accounts: [] };
    } catch { return { verticals: [], accounts: [] }; }
  });

  // Surveys sent & received state
  const [surveysSent, setSurveysSent] = useState([]);
  const [surveysReceived, setSurveysReceived] = useState([]);
  const [sentLoading, setSentLoading] = useState(false);
  const [receivedLoading, setReceivedLoading] = useState(false);
  const [sentError, setSentError] = useState(null);
  const [receivedError, setReceivedError] = useState(null);

  const fetchSurveysSent = async () => {
    setSentLoading(true);
    setSentError(null);
    try {
      const res = await fetch(API_CONFIG.SURVEYS_SENT_URL);
      const json = await res.json();
      if (json.success) setSurveysSent(json.data || []);
      else setSentError(json.error || 'Failed to load data');
    } catch (err) {
      setSentError('Failed to load surveys sent. Please try again.');
    } finally {
      setSentLoading(false);
    }
  };

  const fetchSurveysReceived = async () => {
    setReceivedLoading(true);
    setReceivedError(null);
    try {
      const res = await fetch(API_CONFIG.SURVEYS_RECEIVED_URL);
      const json = await res.json();
      if (json.success) setSurveysReceived(json.data || []);
      else setReceivedError(json.error || 'Failed to load data');
    } catch (err) {
      setReceivedError('Failed to load surveys received. Please try again.');
    } finally {
      setReceivedLoading(false);
    }
  };

  // Fetch data when Feedback tab is active
  useEffect(() => {
    if (activeTab === 'feedback') {
      if (feedbackSubTab === 'sent') fetchSurveysSent();
      else fetchSurveysReceived();
    }
  }, [activeTab, feedbackSubTab]);

  // Fetch customers from BigQuery on mount
  useEffect(() => {
    const fetchCustomers = async () => {
      try {
        const res = await fetch(API_CONFIG.CUSTOMERS_URL);
        const json = await res.json();
        if (json.success && Array.isArray(json.data)) {
          setCustomers(json.data);
        }
      } catch (err) {
        console.error('Failed to load customers:', err);
      }
    };
    fetchCustomers();
  }, []);

  const tabs = [
    { id: 'projects', label: 'Projects', icon: Briefcase },
    { id: 'feedback', label: 'Feedback', icon: MessageSquare },
    { id: 'analytics', label: 'Analytics', icon: BarChart3 },
    { id: 'admin', label: 'Admin', icon: Settings },
  ];

  const handleApplyFilters = (filters) => {
    setActiveFilters(filters);
    try { localStorage.setItem('csatDashboardFilters', JSON.stringify(filters)); } catch {}
  };

  const handleClearFilters = () => {
    const empty = { verticals: [], accounts: [] };
    setActiveFilters(empty);
    try { localStorage.setItem('csatDashboardFilters', JSON.stringify(empty)); } catch {}
  };

  const activeFilterCount = activeFilters.verticals.length + activeFilters.accounts.length;

  const filteredCustomers = customers.filter(c => {
    // Text search
    const matchesSearch = !searchQuery ||
      c.customerName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.account.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.company?.toLowerCase().includes(searchQuery.toLowerCase());

    // Vertical filter
    const matchesVertical = activeFilters.verticals.length === 0 ||
      activeFilters.verticals.includes(c.vertical);

    // Account filter
    const matchesAccount = activeFilters.accounts.length === 0 ||
      activeFilters.accounts.includes(c.account);

    return matchesSearch && matchesVertical && matchesAccount;
  });

  const handleCustomerSaved = (updatedCustomer) => {
    // Update customer in the list
    setCustomers(customers.map(c =>
      c.customerId === updatedCustomer.customerId ? updatedCustomer : c
    ));
    setCustomerToView(updatedCustomer);
  };

  const handleSendSurveyFromDetail = (customer) => {
    setShowCustomerDetail(false);
    setCustomerToView(null);
    setSelectedCustomer(customer);
    setShowAddFeedback(true);
  };

  // If showing customer survey form (public facing)
  if (showSurveyForm) {
    return (
      <CustomerSurveyForm
        surveyData={{
          projectName: 'Agropur CRM Implementation',
          surveyType: 'Common (Dev,Support)',
          quarter: 'Q1-2026',
        }}
        onSubmit={() => setShowSurveyForm(false)}
        onClose={() => setShowSurveyForm(false)}
      />
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950">
      {/* Ambient Background */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -right-40 w-80 h-80 bg-cyan-500/20 rounded-full blur-3xl" />
        <div className="absolute top-1/2 -left-40 w-80 h-80 bg-blue-500/20 rounded-full blur-3xl" />
        <div className="absolute -bottom-40 right-1/3 w-80 h-80 bg-purple-500/20 rounded-full blur-3xl" />
      </div>

      {/* Header */}
      <header className="relative z-10 bg-white/5 backdrop-blur-xl border-b border-white/10">
        <div className="max-w-7xl mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-gradient-to-br from-cyan-400 to-blue-600 rounded-2xl flex items-center justify-center shadow-lg shadow-cyan-500/30">
                <span className="text-white font-black text-lg">M</span>
              </div>
              <div>
                <h1 className="text-xl font-bold text-white tracking-tight">MASTECH DIGITAL</h1>
                <p className="text-cyan-300 text-xs font-medium">Customer Satisfaction Platform</p>
              </div>
            </div>

            {/* Search Bar */}
            <div className="flex-1 max-w-md mx-8">
              <div className="relative">
                <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 w-5 h-5 text-white/40" />
                <input
                  type="text"
                  placeholder="Search customers, projects..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-white/5 border border-white/10 rounded-xl pl-12 pr-4 py-3 text-white placeholder-white/40 focus:outline-none focus:border-cyan-400/50 focus:ring-2 focus:ring-cyan-400/20 transition-all"
                />
              </div>
            </div>

            {/* User Avatar */}
            <div className="flex items-center gap-4">
              <button
                onClick={() => setShowSurveyForm(true)}
                className="px-4 py-2 bg-white/5 border border-white/10 rounded-xl text-white/60 hover:text-white hover:border-white/30 transition-all text-sm"
              >
                Preview Survey
              </button>
              <div className="w-10 h-10 bg-gradient-to-br from-purple-500 to-pink-500 rounded-xl flex items-center justify-center">
                <span className="text-white font-semibold text-sm">AD</span>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Navigation Tabs */}
      <nav className="relative z-10 bg-white/5 backdrop-blur-sm border-b border-white/10">
        <div className="max-w-7xl mx-auto px-6">
          <div className="flex items-center gap-1">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-5 py-4 font-medium transition-all border-b-2 ${
                  activeTab === tab.id
                    ? 'text-cyan-400 border-cyan-400'
                    : 'text-white/50 border-transparent hover:text-white/80'
                }`}
              >
                <tab.icon className="w-4 h-4" />
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <main className="relative z-10 max-w-7xl mx-auto px-6 py-8">
        {/* Projects Tab - Deal Value REMOVED */}
        {activeTab === 'projects' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-bold text-white">
                Active Projects
                <span className="ml-2 text-base font-normal text-white/40">
                  ({filteredCustomers.length}{activeFilterCount > 0 ? ` of ${customers.length}` : ''})
                </span>
              </h2>
              <div className="flex items-center gap-3">
                {activeFilterCount > 0 && (
                  <button onClick={handleClearFilters}
                    className="flex items-center gap-1.5 px-3 py-2 text-white/50 hover:text-white text-sm transition-colors">
                    <X className="w-3.5 h-3.5" />
                    Clear Filters
                  </button>
                )}
                <button
                  onClick={() => setShowFilterModal(true)}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl transition-all relative ${
                    activeFilterCount > 0
                      ? 'bg-cyan-500/20 border border-cyan-400/40 text-cyan-300 hover:bg-cyan-500/30'
                      : 'bg-white/5 border border-white/10 text-white/60 hover:text-white hover:border-white/30'
                  }`}
                >
                  <Filter className="w-4 h-4" />
                  Filter
                  {activeFilterCount > 0 && (
                    <span className="ml-1 px-1.5 py-0.5 bg-cyan-500 text-white text-[10px] font-bold rounded-full min-w-[18px] text-center">
                      {activeFilterCount}
                    </span>
                  )}
                </button>
                <button className="flex items-center gap-2 px-4 py-2 bg-white/5 border border-white/10 rounded-xl text-white/60 hover:text-white hover:border-white/30 transition-all">
                  <RefreshCw className="w-4 h-4" />
                  Refresh
                </button>
              </div>
            </div>

            {/* Projects Grid - Deal Value Removed */}
            {filteredCustomers.length === 0 && (
              <div className="flex flex-col items-center justify-center py-16 text-white/40">
                <Filter className="w-12 h-12 mb-4 text-white/20" />
                <p className="text-lg font-medium text-white/50">No projects match your filters</p>
                <p className="text-sm mt-1">Try adjusting your filter criteria or clear filters</p>
                {activeFilterCount > 0 && (
                  <button onClick={handleClearFilters}
                    className="mt-4 px-4 py-2 bg-cyan-500/20 border border-cyan-400/30 rounded-xl text-cyan-300 text-sm hover:bg-cyan-500/30 transition-all">
                    Clear All Filters
                  </button>
                )}
              </div>
            )}
            <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredCustomers.map((customer) => (
                <div
                  key={customer.id}
                  onClick={() => {
                    setCustomerToView(customer);
                    setShowCustomerDetail(true);
                  }}
                  className="bg-white/5 backdrop-blur-sm rounded-2xl p-6 border border-white/10 hover:border-cyan-400/40 transition-all cursor-pointer group"
                >
                  <div className="flex items-start justify-between mb-4">
                    <div className="w-12 h-12 bg-gradient-to-br from-cyan-400/20 to-blue-500/20 rounded-xl flex items-center justify-center">
                      <Building2 className="w-6 h-6 text-cyan-400" />
                    </div>
                    <span className={`px-3 py-1 rounded-full text-xs font-medium ${
                      customer.revenueQuality >= 90 ? 'bg-emerald-500/20 text-emerald-300' :
                      customer.revenueQuality >= 80 ? 'bg-amber-500/20 text-amber-300' :
                      'bg-red-500/20 text-red-300'
                    }`}>
                      {customer.revenueQuality}% Quality
                    </span>
                  </div>
                  <h3 className="text-white font-semibold text-lg mb-1 group-hover:text-cyan-300 transition-colors">
                    {customer.account}
                  </h3>
                  {customer.projectName && (
                    <p className="text-cyan-300/60 text-xs mb-1">{customer.projectName}</p>
                  )}
                  <p className="text-white/50 text-sm mb-4">{customer.workType}</p>

                  <div className="space-y-2 text-sm">
                    <div className="flex items-center gap-2 text-white/60">
                      <User className="w-4 h-4" />
                      <span>{customer.customerName}</span>
                    </div>
                    <div className="flex items-center gap-2 text-white/60">
                      <Calendar className="w-4 h-4" />
                      <span>{customer.bookingQuarter}</span>
                    </div>
                    <div className="flex items-center gap-2 text-white/60">
                      <Briefcase className="w-4 h-4" />
                      <span>{customer.vertical}</span>
                    </div>
                  </div>

                  {/* Footer without Deal Value */}
                  <div className="mt-4 pt-4 border-t border-white/10 flex items-center justify-between">
                    <ProjectStatusBadge status={customer.projectStatus || 'Active'} />
                    <ChevronRight className="w-5 h-5 text-white/30 group-hover:text-cyan-400 transition-colors" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Feedback Tab */}
        {activeTab === 'feedback' && (
          <div className="space-y-6">
            {/* Header with actions */}
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-bold text-white">Feedback Management</h2>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => setShowAddFeedback(true)}
                  className="flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-semibold rounded-xl hover:from-cyan-400 hover:to-blue-500 transition-all shadow-lg shadow-cyan-500/30"
                >
                  <Plus className="w-4 h-4" />
                  Add Feedback
                </button>
                <button className="flex items-center gap-2 px-5 py-2.5 bg-white/5 border border-white/10 text-white/70 rounded-xl hover:text-white hover:border-white/30 transition-all">
                  <Download className="w-4 h-4" />
                  Export
                </button>
                <button
                  onClick={() => setActiveTab('analytics')}
                  className="flex items-center gap-2 px-5 py-2.5 bg-white/5 border border-white/10 text-white/70 rounded-xl hover:text-white hover:border-white/30 transition-all"
                >
                  <BarChart3 className="w-4 h-4" />
                  Analytics
                </button>
              </div>
            </div>

            {/* Sub-tabs: Survey Sent / Survey Received */}
            <div className="flex gap-2 bg-white/5 backdrop-blur-sm rounded-xl p-1 border border-white/10 w-fit">
              <button
                onClick={() => setFeedbackSubTab('sent')}
                className={`flex items-center gap-2 px-5 py-2.5 rounded-lg font-medium text-sm transition-all ${
                  feedbackSubTab === 'sent'
                    ? 'bg-gradient-to-r from-cyan-500 to-blue-600 text-white shadow-lg shadow-cyan-500/20'
                    : 'text-white/60 hover:text-white hover:bg-white/5'
                }`}
              >
                <Send className="w-4 h-4" />
                Survey Sent
              </button>
              <button
                onClick={() => setFeedbackSubTab('received')}
                className={`flex items-center gap-2 px-5 py-2.5 rounded-lg font-medium text-sm transition-all ${
                  feedbackSubTab === 'received'
                    ? 'bg-gradient-to-r from-cyan-500 to-blue-600 text-white shadow-lg shadow-cyan-500/20'
                    : 'text-white/60 hover:text-white hover:bg-white/5'
                }`}
              >
                <Mail className="w-4 h-4" />
                Survey Received
              </button>
            </div>

            {/* Survey Sent Tab */}
            {feedbackSubTab === 'sent' && (
              <div className="bg-white/5 backdrop-blur-sm rounded-2xl border border-white/10 p-6">
                <div className="flex items-center justify-between mb-5">
                  <h3 className="text-white font-semibold flex items-center gap-2">
                    <Send className="w-5 h-5 text-cyan-400" />
                    Recent Feedback Submitted Details (Top 10)
                  </h3>
                  <button
                    onClick={fetchSurveysSent}
                    disabled={sentLoading}
                    className="flex items-center gap-2 px-3 py-1.5 text-white/50 hover:text-white text-sm rounded-lg hover:bg-white/5 transition-all disabled:opacity-50"
                  >
                    <RefreshCw className={`w-4 h-4 ${sentLoading ? 'animate-spin' : ''}`} />
                    Refresh
                  </button>
                </div>

                {sentLoading && (
                  <div className="flex items-center justify-center py-16">
                    <Loader2 className="w-8 h-8 text-cyan-400 animate-spin" />
                    <span className="ml-3 text-white/60">Loading surveys sent...</span>
                  </div>
                )}

                {sentError && !sentLoading && (
                  <div className="flex items-center justify-center py-16 text-center">
                    <div>
                      <AlertCircle className="w-10 h-10 text-red-400 mx-auto mb-3" />
                      <p className="text-red-300 font-medium">{sentError}</p>
                      <button onClick={fetchSurveysSent} className="mt-3 text-cyan-400 hover:text-cyan-300 text-sm underline">Try again</button>
                    </div>
                  </div>
                )}

                {!sentLoading && !sentError && surveysSent.length === 0 && (
                  <div className="flex items-center justify-center py-16 text-center">
                    <div>
                      <Send className="w-10 h-10 text-white/20 mx-auto mb-3" />
                      <p className="text-white/40 font-medium">No recent surveys sent yet.</p>
                    </div>
                  </div>
                )}

                {!sentLoading && !sentError && surveysSent.length > 0 && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead>
                        <tr className="border-b border-white/10">
                          <th className="py-3 px-4 text-white/50 text-xs font-semibold uppercase tracking-wider">#</th>
                          <th className="py-3 px-4 text-white/50 text-xs font-semibold uppercase tracking-wider">Project Name</th>
                          <th className="py-3 px-4 text-white/50 text-xs font-semibold uppercase tracking-wider">Client Name</th>
                          <th className="py-3 px-4 text-white/50 text-xs font-semibold uppercase tracking-wider">Survey Type</th>
                          <th className="py-3 px-4 text-white/50 text-xs font-semibold uppercase tracking-wider">Submitted At</th>
                        </tr>
                      </thead>
                      <tbody>
                        {surveysSent.map((row, idx) => (
                          <tr key={row.feedbackId || idx} className="border-b border-white/5 hover:bg-white/5 transition-colors">
                            <td className="py-3.5 px-4 text-white/40 text-sm">{idx + 1}</td>
                            <td className="py-3.5 px-4 text-white font-medium text-sm">{row.ProjectName || '-'}</td>
                            <td className="py-3.5 px-4 text-white/80 text-sm">{row.Customer_Name || '-'}</td>
                            <td className="py-3.5 px-4">
                              <span className="px-2.5 py-1 rounded-lg text-xs font-medium bg-blue-500/20 text-blue-300 border border-blue-400/30">
                                {row.SurveyType || '-'}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-white/60 text-sm">{formatDateTimeIST(row.SubmittedAt)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* Survey Received Tab */}
            {feedbackSubTab === 'received' && (
              <div className="bg-white/5 backdrop-blur-sm rounded-2xl border border-white/10 p-6">
                <div className="flex items-center justify-between mb-5">
                  <h3 className="text-white font-semibold flex items-center gap-2">
                    <Mail className="w-5 h-5 text-cyan-400" />
                    Recent Feedback Received (Top 10)
                  </h3>
                  <button
                    onClick={fetchSurveysReceived}
                    disabled={receivedLoading}
                    className="flex items-center gap-2 px-3 py-1.5 text-white/50 hover:text-white text-sm rounded-lg hover:bg-white/5 transition-all disabled:opacity-50"
                  >
                    <RefreshCw className={`w-4 h-4 ${receivedLoading ? 'animate-spin' : ''}`} />
                    Refresh
                  </button>
                </div>

                {receivedLoading && (
                  <div className="flex items-center justify-center py-16">
                    <Loader2 className="w-8 h-8 text-cyan-400 animate-spin" />
                    <span className="ml-3 text-white/60">Loading surveys received...</span>
                  </div>
                )}

                {receivedError && !receivedLoading && (
                  <div className="flex items-center justify-center py-16 text-center">
                    <div>
                      <AlertCircle className="w-10 h-10 text-red-400 mx-auto mb-3" />
                      <p className="text-red-300 font-medium">{receivedError}</p>
                      <button onClick={fetchSurveysReceived} className="mt-3 text-cyan-400 hover:text-cyan-300 text-sm underline">Try again</button>
                    </div>
                  </div>
                )}

                {!receivedLoading && !receivedError && surveysReceived.length === 0 && (
                  <div className="flex items-center justify-center py-16 text-center">
                    <div>
                      <Mail className="w-10 h-10 text-white/20 mx-auto mb-3" />
                      <p className="text-white/40 font-medium">No feedback received yet.</p>
                    </div>
                  </div>
                )}

                {!receivedLoading && !receivedError && surveysReceived.length > 0 && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead>
                        <tr className="border-b border-white/10">
                          <th className="py-3 px-4 text-white/50 text-xs font-semibold uppercase tracking-wider">#</th>
                          <th className="py-3 px-4 text-white/50 text-xs font-semibold uppercase tracking-wider">Project</th>
                          <th className="py-3 px-4 text-white/50 text-xs font-semibold uppercase tracking-wider">Respondent</th>
                          <th className="py-3 px-4 text-white/50 text-xs font-semibold uppercase tracking-wider">Survey Type</th>
                          <th className="py-3 px-4 text-white/50 text-xs font-semibold uppercase tracking-wider">Avg Score</th>
                        </tr>
                      </thead>
                      <tbody>
                        {surveysReceived.map((row, idx) => {
                          const ratings = [row.csatq1, row.csatq2, row.csatq3, row.csatq4, row.csatq5, row.csatq6].map(Number).filter(v => v > 0);
                          const avgScore = ratings.length > 0 ? (ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(1) : 'N/A';
                          return (
                            <tr key={row.feedbackId || idx} className="border-b border-white/5 hover:bg-white/5 transition-colors">
                              <td className="py-3.5 px-4 text-white/40 text-sm">{idx + 1}</td>
                              <td className="py-3.5 px-4 text-white font-medium text-sm">{row.projectName || '-'}</td>
                              <td className="py-3.5 px-4 text-white/80 text-sm">{row.respondent || '-'}</td>
                              <td className="py-3.5 px-4">
                                <span className="px-2.5 py-1 rounded-lg text-xs font-medium bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                                  {row.surveyType || '-'}
                                </span>
                              </td>
                              <td className="py-3.5 px-4">
                                {avgScore !== 'N/A' ? (
                                  <div className="flex items-center gap-2">
                                    <div className="flex items-center gap-0.5">
                                      {[1, 2, 3, 4, 5].map((star) => (
                                        <Star key={star} size={13} className={star <= Math.round(Number(avgScore)) ? 'fill-amber-400 text-amber-400' : 'text-white/20'} />
                                      ))}
                                    </div>
                                    <span className="text-white/60 text-xs">{avgScore}/5</span>
                                  </div>
                                ) : (
                                  <span className="text-white/40 text-sm">N/A</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Analytics Tab */}
        {activeTab === 'analytics' && <AnalyticsDashboard customers={customers} />}

        {/* Admin Tab */}
        {activeTab === 'admin' && <AdminPortal />}
      </main>

      {/* Customer Detail/Edit Modal */}
      <CustomerDetailEditModal
        isOpen={showCustomerDetail}
        onClose={() => {
          setShowCustomerDetail(false);
          setCustomerToView(null);
        }}
        customer={customerToView}
        onSave={handleCustomerSaved}
        onSendSurvey={handleSendSurveyFromDetail}
      />

      {/* Add Feedback Modal */}
      <AddFeedbackModal
        isOpen={showAddFeedback}
        onClose={() => setShowAddFeedback(false)}
        customers={customers}
      />

      {/* Vertical Filter Modal */}
      <FilterModal
        isOpen={showFilterModal}
        onClose={() => setShowFilterModal(false)}
        onApply={handleApplyFilters}
        customers={customers}
        initialFilters={activeFilters}
      />
    </div>
  );
}
