// قواعد إجبارية على مستورد الميزانية (اتعلمناها من غلطة حقيقية):
//  ١) صف الإجمالي «الاجمالى» مايتحمّلش كبند خامس.
//  ٢) الملف اللي مجموعه مش مطابق لإجماليه بيترفض.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import XLSX from 'xlsx';
import { readBudgetFile, checkTotals, isTotalLabel } from '../src/lib/budget-file.js';

const MONTHS = ['يناير', 'فبراير', 'مارس', 'ابريل', 'مايو', 'يونيو', 'يوليو', 'اغسطس', 'سبتمبر', 'اكتوبر', 'نوفمبر', 'ديسمبر'];

function writeSheet(rows, file) {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'Budget 2026');
  XLSX.writeFile(wb, file);
  return file;
}

const row = (label, perMonth) => [label, ...MONTHS.map(() => perMonth), perMonth * 12];
const tmp = () => path.join(os.tmpdir(), `budget-test-${Date.now()}-${Math.random().toString(36).slice(2)}.xlsx`);

test('صف «الاجمالى» بيتشال ومش بيتحسب بند', () => {
  const f = writeSheet([
    ['البند', ...MONTHS, 'الاجمالى'],
    row('الدلتا - ميدرايت', 1000),
    row('الصعيد', 2000),
    ['الاجمالى', ...MONTHS.map(() => 3000), 36000],
  ], tmp());
  const [{ lines }] = readBudgetFile(f);
  const check = checkTotals(lines);
  assert.equal(check.dataLines.length, 2, 'البندان بس');
  assert.equal(check.totalRowsExcluded, 1, 'صف الإجمالي اتشال');
  assert.equal(check.grand.total, 36000 * 100);
  assert.equal(check.ok, true);
  fs.unlinkSync(f);
});

test('«الاجمالى» بألف مقصورة بتتعرف كصف إجمالي (ده اللي كان بيكسر الرقم)', () => {
  assert.equal(isTotalLabel('الاجمالى'), true);
  assert.equal(isTotalLabel('الاجمالي'), true);
  assert.equal(isTotalLabel('Total'), true);
  assert.equal(isTotalLabel('الدلتا - الرعاية الطبية'), false);
});

test('ملف مجموعه مش مطابق لإجماليه بيترفض', () => {
  const f = writeSheet([
    ['البند', ...MONTHS, 'الاجمالى'],
    row('الدلتا - ميدرايت', 1000),
    row('الدلتا - ميدرايت', 1000), // صف متكرر بالغلط
    ['الاجمالى', ...MONTHS.map(() => 1000), 12000],
  ], tmp());
  const [{ lines }] = readBudgetFile(f);
  const check = checkTotals(lines);
  assert.equal(check.ok, false, 'المجموع ٢٤٠٠٠ والإجمالي ١٢٠٠٠');
  assert.equal(check.diff, 12000 * 100);
  fs.unlinkSync(f);
});

test('ملف من غير صف إجمالي: البنود كلها بتحمّل ومفيش رفض', () => {
  const f = writeSheet([
    ['البند', ...MONTHS, 'الاجمالى'],
    row('القاهرة - بريميوم', 500),
  ], tmp());
  const [{ lines }] = readBudgetFile(f);
  const check = checkTotals(lines);
  assert.equal(check.dataLines.length, 1);
  assert.equal(check.ok, true);
  fs.unlinkSync(f);
});
