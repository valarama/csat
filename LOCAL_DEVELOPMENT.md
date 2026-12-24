# Local Development Setup

This guide explains how to run the CSAT Dashboard locally with mock data fallback (no BigQuery credentials needed).

## Quick Start

### Option 1: Run both servers with one command
```bash
npm run dev
```
This uses `concurrently` to start both the backend and React dev server in parallel.

### Option 2: Run servers separately

**Terminal 1 - Backend Server (port 8000):**
```bash
npm run server
# or
node server.js
```

**Terminal 2 - React Dev Server (port 3000):**
```bash
npm start
```

## Architecture

- **Frontend**: React dev server on `http://localhost:3000`
- **Backend**: Express API on `http://localhost:8000`
- **Proxy**: React automatically proxies API calls from port 3000 → port 8000 (via `"proxy": "http://localhost:8000"` in package.json)

## API Endpoints (Available with Mock Data)

All endpoints return mock/sample data when BigQuery credentials are unavailable:

- `GET /api/verticals` - 5 sample verticals (CCR, FSP, Health Sciences, Diversified, Growth Markets)
- `GET /api/analytics` - Analytics with 155 total customers, 18 submitted surveys
- `GET /api/admin/customers` - 40 sample customers across 5 companies
- `GET /api/getFeedback` - 3 sample feedback submissions
- `GET /health` - Health check endpoint
- `POST /api/admin/customers` - Add customer (demo mode)
- `PUT /api/admin/customers/:id` - Update customer (demo mode)
- `DELETE /api/admin/customers/:id` - Delete customer (demo mode)

## Testing

Test the backend API directly:
```bash
curl http://localhost:8000/api/verticals
curl http://localhost:8000/api/analytics
curl http://localhost:8000/api/admin/customers
curl http://localhost:8000/api/getFeedback
```

Test through React proxy:
```bash
curl http://localhost:3000/api/verticals
```

## Mock Data Details

### Sample Customers (40 total)
- **Agropur** (8 contacts) - CCR vertical
- **Ahold** (10 contacts) - FSP vertical
- **ANBTX** (7 contacts) - Health Sciences vertical
- **Toronto Hydro** (6 contacts) - Diversified vertical
- **53.com** (9 contacts) - Growth Markets vertical

### Sample Analytics
- Total Customers: 155
- Submitted Surveys: 18
- Pending Surveys: 137
- Average Score: 4.2
- Completion Rate: 12%

### Sample Feedback (3 entries)
1. Agropur CRM Implementation - Score: 4.5
2. Ahold MDM Services - Score: 4.8
3. ANBTX Snowflake - Score: 4.2

## Production Deployment

When deploying to Cloud Run, the app will automatically use real BigQuery data if the service account has proper IAM roles:
- `roles/bigquery.jobUser`
- `roles/bigquery.dataViewer`

See `BIGQUERY_SETUP_GUIDE.md` for production setup instructions.

## Troubleshooting

### Port Already in Use
```bash
# Kill process on port 8000
lsof -i :8000 | awk 'NR>1 {print $2}' | xargs kill -9

# Kill process on port 3000
lsof -i :3000 | awk 'NR>1 {print $2}' | xargs kill -9
```

### React shows "Error: Server returned HTML instead of JSON"
This means the proxy isn't routing API calls correctly. Verify:
1. Backend is running on port 8000: `curl http://localhost:8000/health`
2. Proxy is configured in package.json: `"proxy": "http://localhost:8000"`
3. Restart both servers

### BigQuery Errors in Logs
Don't worry! The app falls back to mock data automatically. These warnings are expected:
- "Could not load the default credentials"
- "Access Denied"
- "Permission denied"

The server.js catches these errors and returns sample data instead.
