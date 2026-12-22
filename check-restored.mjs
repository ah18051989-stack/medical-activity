import { openDb, q } from './src/db/index.js';

const db = openDb('/tmp/restore-test/restored.db');
const claims = q.get(db, `SELECT COUNT(*) AS n, SUM(billed_piasters) AS billed, SUM(COALESCE(ins_amount_piasters,0)) AS ins,
  SUM(COALESCE(claimed_piasters,0)) AS claimed FROM act_claims`);
const members = q.get(db, 'SELECT COUNT(*) AS n FROM act_members');
const provs = q.get(db, 'SELECT COUNT(*) AS n FROM act_providers');
const contracts = q.get(db, 'SELECT COUNT(*) AS n FROM act_contracts');
console.log('claims', JSON.stringify(claims));
console.log('members', members.n, 'providers', provs.n, 'contracts', contracts.n);
const expected = { n: 1152625, billed: 26370141548, ins: 5066246120, claimed: 38278300814 };
const ok = Number(claims.n) === expected.n && Number(claims.billed) === expected.billed
  && Number(claims.ins) === expected.ins && Number(claims.claimed) === expected.claimed;
console.log(ok ? 'النسخة سليمة: كل الإجماليات مطابقة لقاعدة الإنتاج' : 'في فرق بين النسخة والإنتاج');
console.log(JSON.stringify({ expected, got: { n: Number(claims.n), billed: Number(claims.billed), ins: Number(claims.ins), claimed: Number(claims.claimed) } }));
