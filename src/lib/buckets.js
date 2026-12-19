// تصنيف مقدم الخدمة → وعاء الحساب. مصدر واحد للحقيقة يستخدمه المستورد والتطبيق.
export const PROVIDER_CLASSES = ['medical_sector', 'network', 'gov_insurance', 'factory_clinic'];

export const CLASS_AR = {
  medical_sector: 'القطاع الطبي (المستشفيات)',
  network: 'خارج الشبكة',
  gov_insurance: 'تأمين صحي حكومي',
  factory_clinic: 'عيادة مصنع',
};

// الأوعية اللي بتتخصم من الاستهلاك
export const CONSUMPTION_BUCKETS = ['medical_sector', 'network'];
// الأوعية اللي بتتحسب وفورات (مش استهلاك)
export const SAVINGS_BUCKETS = ['gov_savings', 'factory_savings'];

export const BUCKET_AR = {
  medical_sector: 'القطاع الطبي (المستشفيات)',
  network: 'خارج الشبكة',
  gov_savings: 'وفورات التأمين الصحي',
  factory_savings: 'وفورات عيادات المصانع',
};

export function bucketForClass(cls) {
  if (cls === 'gov_insurance') return 'gov_savings';
  if (cls === 'factory_clinic') return 'factory_savings';
  if (cls === 'medical_sector') return 'medical_sector';
  return 'network';
}

export function sectorForClass(cls) {
  return cls === 'medical_sector' || cls === 'factory_clinic' ? 'internal' : 'external';
}

export const isSavings = (bucket) => SAVINGS_BUCKETS.includes(bucket);
