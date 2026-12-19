import XLSX from 'xlsx';
// بيانات مخترعة بالكامل — أسماء وأرقام وهمية، للاختبار بس.
const nd = [
  ['BRANCH_NAME','STARTING_DATE','EXPIRY_DATE','BENEFIT_NAME','CARD_NO','MEMBER_ID','ENG_MEMBER_NAME','DATE_OF_BIRTH','AGE','COST_CENTER','SERVICE_NAME','LIMITS_ALL_SERVICES','DUE_LIMIT','ACT_NAME','DRUG_CATEGORY','ICD_CODE','PROVIDER_ID','PROVIDER_ENG_NAME','PROVIDER_TYPE_NAME','CLAIM_ID','FORM_ID','ACT_DATE','TOT_CLAIMED_VALUE','CLIENT_SHAREE'],
  ['شركة تجريبية أ','2026-01-01','2026-12-31','برنامج أ','C0001','M0001','Test Member One','1990-01-01',36,'CC1','عيادة خارجية',5000,4000,'Consultation','','J00','P1','Test Hospital','hospital','CL1','F1','2026-01-15',1500,300],
  ['شركة تجريبية أ','2026-01-01','2026-12-31','برنامج أ','C0002','M0002','Test Member Two','1991-02-02',35,'CC1','صيدلية',5000,4500,'Amoxicillin','antibiotic','J01','P2','Test Pharmacy','pharmacy','CL2','F2','2026-03-04',420,84],
  ['شركة تجريبية ب','2026-02-01','2027-01-31','برنامج ب','C0003','M0003','Test Member Three','1992-03-03',34,'CC2','أشعة',8000,8000,'X-Ray','','Z00','P3','Test Scan','scan','CL3','F3','2026-05-20',980,196],
];
const md = [
  ['CLIENT ORGANIZATION NAME','INSURANCE COMPANY','REQUESTED','DISCOUNT','INSURANCE SHARE','INSURED SHARE','CHRONIC FORM ID','DIAGNOSIS IS CHRONIC','APPROVAL ID','APPROVAL STATUS','CLAIM TYPE','PROGRAM TYPE','MAIN PROVIDER NO','PROVIDER NAME','MEMBER NAME','EMPLOYEE ID','SERVICE DATE','SERVICE NAME','EXCEPTION AMOUNT','DETAIL SERVICE REJECTION REASON','COVERAGE PLAN'],
  ['Test Org Cairo','Test Insurer',1500,0,1200,300,'','No','AP1','Approved','Medical','A','PR1','Test Hospital','Test Member One','E0001','2026-01-10','Consultation',0,'','Gold'],
  ['Test Org Cairo','Test Insurer',800,0,640,160,'','No','AP2','Approved','Medical','A','PR2','Test Pharmacy','Test Member Two','E0002','2026-02-11','Amoxicillin',0,'','Gold'],
  ['Test Org Saied','Test Insurer',2500,0,2000,500,'','Yes','AP3','Approved','Medical','B','PR3','Test Hospital','Test Member Three','E0003','2026-06-05','Dialysis',120,'خارج اللائحة','Silver'],
];
for (const [name, rows] of [['/tmp/fixture-nicedeer.xlsx', nd], ['/tmp/fixture-medright.xlsx', md]]) {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'Sheet1');
  XLSX.writeFile(wb, name);
  console.log('wrote', name);
}
