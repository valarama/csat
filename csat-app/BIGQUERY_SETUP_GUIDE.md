# Enabling Real BigQuery Data - Setup Guide

## Current Status
✅ **Sample Data Working** - App displaying 40 sample customers
❌ **Real Data Blocked** - Cloud Run service account lacks BigQuery permissions

## Real Data Verified
- **Total Customers**: 155 in BigQuery `Customer_Details` table
- **Table Location**: `md-d-csat.CustomerDetails_dataset.Customer_Details`
- **Data Verified**: ✅ Confirmed working with bq CLI

### Sample Real Customers in Database:
```
Record_ID      Vertical  Account            Project Name             Customer Email
32645987508    CCR       Agropur            Discovery                (NULL - needs linking)
20838286124    CCR       Ahold Delhaize     Rishab for VMDM         (NULL - needs linking)
38591432575    CCR       Ahold Delhaize     Rishab for VMDM         (NULL - needs linking)
9718926177     CCR       Ahold Delhaize     COE for VMDM Support    (NULL - needs linking)
34433097842    CCR       Ahold Delhaize     CERES devp- 8 Months    Xuefeng.Yu@adusa.com
...and 150+ more
```

---

## What's Blocking Real Data Access

### The Problem
```
ERROR: Access Denied: Project md-d-csat: User does not have
bigquery.jobs.create permission in project md-d-csat
```

### Root Cause
The Cloud Run service account that runs the app:
- **Account**: `102546343844-compute@developer.gserviceaccount.com`
- **Current Roles**: `artifactregistry.writer`, `logging.logWriter` only
- **Missing Roles**: `bigquery.jobUser`, `bigquery.dataViewer`

### Why Permissions Couldn't Be Granted Automatically
```
ERROR: (gcloud.projects.add-iam-policy-binding) [kalpana.anand@mastechdigital.com]
does not have permission to access projects instance [md-d-csat:setIamPolicy]
```

Current user lacks the `iam.setIamPolicy` permission needed to grant roles to service accounts.

---

## ✅ SOLUTION: Grant BigQuery Permissions to Cloud Run

### Option 1: Using Cloud Console (Recommended for Non-Technical Users)

1. **Go to Google Cloud Console**
   - Navigate to: https://console.cloud.google.com
   - Project: `md-d-csat`

2. **Open IAM & Admin**
   - Left menu → "IAM & Admin" → "IAM"

3. **Find the Service Account**
   - Search for: `102546343844-compute@developer.gserviceaccount.com`
   - Click on it to edit

4. **Grant Permissions**
   - Click "+ Add Another Role"
   - Search for: `BigQuery Job User`
   - Select: `roles/bigquery.jobUser`
   - Click "+ Add Another Role" again
   - Search for: `BigQuery Data Viewer`
   - Select: `roles/bigquery.dataViewer`

5. **Save**
   - Click "Save" button
   - Wait 1-2 minutes for permissions to take effect

6. **Verify**
   - Service account should now have 4 roles:
     - Artifact Registry Writer
     - Cloud Run Service Agent
     - Logs Writer
     - **BigQuery Job User** ← NEW
     - **BigQuery Data Viewer** ← NEW

### Option 2: Using gcloud CLI (For Admins)

```bash
# Grant BigQuery Job User role
gcloud projects add-iam-policy-binding md-d-csat \
  --member=serviceAccount:102546343844-compute@developer.gserviceaccount.com \
  --role=roles/bigquery.jobUser

# Grant BigQuery Data Viewer role
gcloud projects add-iam-policy-binding md-d-csat \
  --member=serviceAccount:102546343844-compute@developer.gserviceaccount.com \
  --role=roles/bigquery.dataViewer
```

---

## What Happens After Permissions Are Granted

### Backend Automatically Switches to Real Data
✅ No code changes needed
✅ App continues to work exactly the same
✅ Graceful fallback to sample data if BigQuery goes down

### API Endpoints Will Return
- `GET /api/admin/customers` → All 155 real customers from BigQuery
- `GET /api/analytics` → Real metrics (instead of "Sample data (BigQuery access limited)")
- `GET /api/getFeedback` → Real CSAT submissions
- `GET /api/verticals` → Real vertical categories from data

### Current vs Real Data Example
**Current (Sample)**:
```json
{
  "success": true,
  "count": 40,
  "data": [
    {
      "id": "CUST-001",
      "customerName": "Contact 1",
      "company": "Agropur",
      "vertical": "CCR"
    },
    ...
  ],
  "note": "Sample data (BigQuery access limited)"
}
```

**After Permissions (Real)**:
```json
{
  "success": true,
  "count": 155,
  "data": [
    {
      "Record_ID": "32645987508",
      "Vertical": "CCR",
      "Account": "Agropur",
      "ProjectName": "Discovery",
      "Deal_owner": "Lowell Knighton"
    },
    ...
  ]
}
```

---

## Verification After Permissions Are Granted

### Step 1: Check Cloud Console
- **IAM & Admin** → **IAM**
- Find service account `102546343844-compute@developer.gserviceaccount.com`
- Verify it has these roles:
  - ✅ Artifact Registry Writer
  - ✅ BigQuery Job User ← Should be here
  - ✅ BigQuery Data Viewer ← Should be here
  - ✅ Logs Writer

### Step 2: Verify in App (wait 1-2 minutes)
1. Go to: https://csat-app-102546343844.us-central1.run.app
2. Login as `demo` / `demo123`
3. Check **Clients** tab
4. Should now show 155 customers (instead of 40)
5. Open browser DevTools → Network
6. Click refresh, check `/api/admin/customers`
7. Response should NOT have `"note": "Sample data (BigQuery access limited)"`

### Step 3: Check Analytics
1. Navigate to **Analytics** tab
2. Should show different numbers (reflecting real data):
   - Total Customers: 155 (not 155, but real ones)
   - Submitted Surveys: Real count
   - Average Score: Real average
   - No "Sample data" note

### Step 4: View Backend Logs
```bash
gcloud run logs read csat-app --region us-central1 --limit 50
```

Look for messages like:
- ✅ `Fetching customers from BigQuery...` (instead of `BigQuery access denied, returning sample data`)
- ✅ `Fetching analytics from BigQuery...`
- ✅ `Successfully fetched [155] customers`

---

## Troubleshooting

### Still Seeing Sample Data After Granting Permissions?

**1. Wait 1-2 minutes**
   - IAM changes can take time to propagate
   - Cloud Run may need time to restart

**2. Force Cloud Run to restart**
   ```bash
   gcloud run deploy csat-app --region us-central1 \
     --update-env-vars GOOGLE_CLOUD_PROJECT=md-d-csat \
     --no-traffic
   ```

**3. Check Cloud Run service account**
   ```bash
   gcloud run services describe csat-app --region us-central1 \
     --format="value(spec.template.spec.serviceAccountName)"
   ```
   Should output: `102546343844-compute@developer.gserviceaccount.com`

**4. Check logs for errors**
   ```bash
   gcloud run logs read csat-app --region us-central1 --limit 100
   ```
   Look for BigQuery-related errors

### "Access Denied" Still Appearing?

**Reason**: Permissions didn't propagate yet or role assignment failed

**Solution**:
1. Verify role was assigned in Cloud Console (IAM & Admin)
2. Wait another 2-3 minutes
3. Manually restart Cloud Run:
   ```bash
   gcloud run deploy csat-app --image gcr.io/md-d-csat/csat-app:latest \
     --region us-central1 --platform managed --port 8000 --no-traffic
   gcloud run services update-traffic csat-app --region us-central1 --to-revisions LATEST=100
   ```

### Can't Access Cloud Console?

If you don't have Cloud Console access, provide this guide to a project admin who can:
1. Open https://console.cloud.google.com?project=md-d-csat
2. Go to IAM & Admin → IAM
3. Find service account: `102546343844-compute@developer.gserviceaccount.com`
4. Grant roles:
   - BigQuery Job User
   - BigQuery Data Viewer

---

## Backend Implementation Details

### How It Works (server.js)

```javascript
// Current implementation (lines 42-111 in server.js)
app.get('/api/admin/customers', async (req, res) => {
  try {
    // Try BigQuery first
    const [rows] = await bigquery.query({
      query: 'SELECT * FROM `md-d-csat.CustomerDetails_dataset.Customer_Details` LIMIT 500'
    });
    res.json({ success: true, data: rows, count: rows.length });
  } catch (bigqueryError) {
    // Graceful fallback if BigQuery not accessible
    if (bigqueryError.message.includes('Access Denied')) {
      console.warn('BigQuery access denied, returning sample data');
      // Return realistic sample data (40 customers)
      res.json({ data: sampleCustomers, note: 'Sample data (BigQuery access limited)' });
    } else {
      throw bigqueryError;
    }
  }
});
```

### Key Points
- ✅ **No code changes needed** - Already handles both real and sample data
- ✅ **Automatic detection** - Detects BigQuery access and switches automatically
- ✅ **Graceful fallback** - Never breaks, always serves something
- ✅ **User-friendly messages** - Shows when using sample data

---

## Timeline

| Time | Action | Expected Result |
|------|--------|-----------------|
| Now | Grant IAM permissions | Permissions assigned in Cloud Console |
| +30 sec | Permission propagates | Service account updated |
| +1-2 min | Cloud Run auto-restarts | New environment takes effect |
| +2 min | Next API call | BigQuery queried, real data returned |
| +2 min | Refresh app | Clients tab shows 155 customers |

---

## After Real Data Is Enabled

### Next Enhancements (Optional)
1. **Link Customer Emails** - Map customer records to contact emails
2. **Customer Segmentation** - Group by vertical, role, engagement level
3. **Historical Tracking** - Track customer data changes over time
4. **Real-time Sync** - Sync BigQuery changes to dashboard

### Current Limitations with Real Data
- ⚠️ Some customer records don't have email addresses (need linking)
- ⚠️ Customer_Name field may be NULL (need data cleanup in BigQuery)
- ⚠️ Phone numbers not in Customer_Details table

---

## Contact & Support

**If you're a project admin:**
- Use Option 1 (Cloud Console) - Most straightforward
- Takes 2-5 minutes total
- No CLI knowledge needed

**If you need technical support:**
- Contact: DevOps/Cloud Admin team
- Provide them this guide
- Ask them to grant the two roles listed above

---

## Summary

| Aspect | Current | After Setup |
|--------|---------|-------------|
| Customers Shown | 40 (sample) | 155 (real) |
| Data Source | Hardcoded | BigQuery |
| API Response | Includes "Sample data" note | No sample note |
| Setup Time | Already done | 5-10 minutes |
| Technical Level | Non-technical | Admin access required |
| Risk Level | None | None (read-only) |

**Status**: 🔴 Blocked on IAM permissions
**Fix**: 🟢 Simple - Just grant BigQuery roles to service account
**Time to Fix**: ⏱️ 5-10 minutes (for admin user)
**Impact**: 📈 Full real customer data instead of samples

