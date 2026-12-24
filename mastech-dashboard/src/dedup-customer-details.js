/**
 * Deduplication script for BigQuery Customer_Details table.
 * Table: md-d-csat.CustomerDetails_dataset.Customer_Details
 *
 * Usage:
 *   1. Authenticate: gcloud auth login --update-adc
 *   2. Run: node dedup-customer-details.js
 *
 * What it does:
 *   - Identifies duplicate rows (all columns identical)
 *   - Shows duplicates before removing them
 *   - Replaces the table with deduplicated data (keeps one row per unique combination)
 */

const { BigQuery } = require('@google-cloud/bigquery');

const PROJECT_ID = 'md-d-csat';
const DATASET_ID = 'CustomerDetails_dataset';
const TABLE_ID = 'Customer_Details';
const FULL_TABLE = `\`${PROJECT_ID}.${DATASET_ID}.${TABLE_ID}\``;

const DEDUP_COLUMNS = [
  'Record_ID', 'Vertical', 'Account', 'Work_Type', 'Offering', 'Booking_Quarter',
  'Project_Manager', 'Delivery_Lead', 'Deal_owner', 'Revenue_Quality',
  'Amount_in_company_currency', 'Customer_Name', 'Customer_MailId', 'Customer_Role',
];

const bigquery = new BigQuery({ projectId: PROJECT_ID });

async function main() {
  console.log('=== Customer_Details Deduplication Script ===\n');

  // Step 1: Get current row count
  const [totalResult] = await bigquery.query(`SELECT COUNT(*) as total FROM ${FULL_TABLE}`);
  const totalRows = totalResult[0].total;
  console.log(`Total rows in Customer_Details: ${totalRows}`);

  // Step 2: Find duplicates (all columns)
  const colList = DEDUP_COLUMNS.join(', ');
  const [dupes] = await bigquery.query(`
    SELECT ${colList}, COUNT(*) as duplicate_count
    FROM ${FULL_TABLE}
    GROUP BY ${colList}
    HAVING COUNT(*) > 1
    ORDER BY duplicate_count DESC
  `);

  if (dupes.length === 0) {
    console.log('\nNo duplicates found. Table is clean.');
    return;
  }

  console.log(`\nFound ${dupes.length} duplicate group(s):\n`);
  let totalDuplicateRows = 0;
  dupes.forEach(d => {
    console.log(`  ${d.Account} | ${d.Vertical} | ${d.Customer_Name || '(null)'} | x${d.duplicate_count}`);
    totalDuplicateRows += (d.duplicate_count - 1);
  });
  console.log(`\nTotal extra duplicate rows to remove: ${totalDuplicateRows}`);
  console.log(`Rows after dedup: ${totalRows - totalDuplicateRows}`);

  // Step 3: Remove duplicates using CREATE OR REPLACE with ROW_NUMBER()
  console.log('\nRemoving duplicates...');

  const dedupQuery = `
    CREATE OR REPLACE TABLE ${FULL_TABLE} AS
    SELECT * EXCEPT(row_num)
    FROM (
      SELECT *,
        ROW_NUMBER() OVER (
          PARTITION BY ${colList}
          ORDER BY Record_ID
        ) AS row_num
      FROM ${FULL_TABLE}
    )
    WHERE row_num = 1
  `;

  await bigquery.query(dedupQuery);

  // Step 4: Verify
  const [afterResult] = await bigquery.query(`SELECT COUNT(*) as total FROM ${FULL_TABLE}`);
  console.log(`\nDeduplication complete!`);
  console.log(`Rows before: ${totalRows}`);
  console.log(`Rows after:  ${afterResult[0].total}`);
  console.log(`Removed:     ${totalRows - afterResult[0].total} duplicate rows`);
}

main().catch(err => {
  console.error('Error:', err.message);
  if (err.message.includes('credentials') || err.message.includes('auth') || err.message.includes('reauth')) {
    console.error('\nPlease re-authenticate first:\n  gcloud auth login --update-adc');
  }
  process.exit(1);
});
