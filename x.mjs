import csv, collections, json
import pg from 'pg';
from openpyxl import load_workbook;

const wb = load_workbook('/downloads/Service Mapping.xlsx', { dataOnly: true });
const ws = wb.getWorksheet('Service Mapping');
const mp = new Map();
for (let r = 2; r <= ws.rowCount; r += 1) {
  const nd = String(ws.getCell(r, 1).value || '').trim();
  const tg = String(ws.getCell(r, 3).value || '').trim();
  if (nd && tg) mp.set(nd.toLowerCase(), tg);
}
console.log('mapping rows', mp.size);
