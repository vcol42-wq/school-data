import { SchoolSupervisorMessage, SupervisorTier } from '../types';

const STORAGE_KEY = 'diyala_supervisor_messages_v1';

// Initial Mock Messages demonstrating principal requests
const INITIAL_MESSAGES: SchoolSupervisorMessage[] = [
  {
    id: 'msg_001',
    schoolId: 'sch_sec_02',
    schoolName: 'ثانوية دجلة للبنات',
    tier: 'secondary',
    stage: 'secondary',
    managerName: 'أ. هناء عبد الكريم',
    requestType: 'staff_shortage',
    subjectName: 'اللغة الإنجليزية',
    title: 'طلب عاجل لتنسيب مدرسة لغة إنجليزية لسد شاغر',
    details: 'نحيطكم علماً بوجود شاغر تدريسي في مادة اللغة الإنجليزية بواقع 10 حصص أسبوعية بعد إجازة الوضع للأستاذة، ونرجو سرعة تنسيب مدرسة أو إكمال نصاب من إحدى المدارس المجاورة تفادياً لتأخر المنهج.',
    urgency: 'critical',
    timestamp: new Date(Date.now() - 1000 * 60 * 60 * 3).toISOString(),
    status: 'pending'
  },
  {
    id: 'msg_002',
    schoolId: 'sch_sec_01',
    schoolName: 'إعدادية بعقوبة للبنين',
    tier: 'secondary',
    stage: 'preparatory',
    managerName: 'أ. فاضل الخفاجي',
    requestType: 'staff_surplus',
    subjectName: 'التربية الرياضية',
    title: 'إشعار بوجود فائض في ملاك التربية الرياضية',
    details: 'يوجد لدى مدرستنا فائض في مدرسين اثنين للتربية الرياضية بواقع 14 حصة زائدة عن النصاب الفعلي للمدرسة، نرجو إجراء التسوية اللازمة لنقلهم أو إكمال نصابهم في ثانوية أخرى بحاجة.',
    urgency: 'normal',
    timestamp: new Date(Date.now() - 1000 * 60 * 60 * 18).toISOString(),
    status: 'pending'
  },
  {
    id: 'msg_003',
    schoolId: 'sch_pri_02',
    schoolName: 'مدرسة بابل الابتدائية للبنات',
    tier: 'primary',
    stage: 'primary',
    managerName: 'ست أمل الموسوي',
    requestType: 'add_vice_principal',
    title: 'طلب استحداث منصب معاون ثانٍ وفق المعايير الوزارية',
    details: 'تجاوز عدد التلميذات في مدرستنا 620 تلميذة موزعات على 14 شعبة، ولدينا معاون واحد فقط حالياً، نرجو الموافقة على تكليف معاون ثانٍ لإدارة الشؤون التعليمية وحفظ النظام.',
    urgency: 'urgent',
    timestamp: new Date(Date.now() - 1000 * 60 * 60 * 28).toISOString(),
    status: 'pending'
  }
];

export function getSupervisorMessages(): SchoolSupervisorMessage[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(INITIAL_MESSAGES));
      return INITIAL_MESSAGES;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : INITIAL_MESSAGES;
  } catch (e) {
    console.error('Error loading supervisor messages:', e);
    return INITIAL_MESSAGES;
  }
}

export function saveSupervisorMessage(
  msg: Omit<SchoolSupervisorMessage, 'id' | 'timestamp' | 'status'>
): SchoolSupervisorMessage {
  const current = getSupervisorMessages();
  const newMsg: SchoolSupervisorMessage = {
    ...msg,
    id: `msg_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    timestamp: new Date().toISOString(),
    status: 'pending'
  };

  const updated = [newMsg, ...current];
  localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  return newMsg;
}

export function updateSupervisorMessageStatus(
  id: string,
  status: 'reviewed' | 'resolved',
  reply?: string
): void {
  const current = getSupervisorMessages();
  const updated = current.map(msg => {
    if (msg.id === id) {
      return {
        ...msg,
        status,
        supervisorReply: reply !== undefined ? reply : msg.supervisorReply,
        resolvedAt: status === 'resolved' ? new Date().toISOString() : msg.resolvedAt
      };
    }
    return msg;
  });
  localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
}

export function getSchoolMessages(schoolId: string): SchoolSupervisorMessage[] {
  return getSupervisorMessages().filter(m => m.schoolId === schoolId);
}

export function getUnreadMessagesCount(tier?: SupervisorTier): number {
  const messages = getSupervisorMessages();
  return messages.filter(m => m.status === 'pending' && (!tier || m.tier === tier)).length;
}
