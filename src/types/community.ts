export type EventType = 'Workshop' | 'Study Jam' | 'Hackathon' | 'Tech Talk' | 'Info Session';
export type TechTrack = 'Cloud & DevOps' | 'AI & ML' | 'Android & Kotlin' | 'Web & Firebase' | 'Community';
export type EventFormat = 'In-Person' | 'Hybrid' | 'Virtual';
export type EventStatus = 'upcoming' | 'ongoing' | 'past' | 'cancelled';
export type UpdateCategory = 'Announcement' | 'Event Recap' | 'Call for Speakers' | 'Campus Notice' | 'Resource';
export type YearOfStudy = '1st Year' | '2nd Year' | '3rd Year' | '4th Year' | 'Faculty / Alumni';

export const EVENT_TYPES: EventType[] = ['Workshop', 'Study Jam', 'Hackathon', 'Tech Talk', 'Info Session'];
export const TECH_TRACKS: TechTrack[] = ['Cloud & DevOps', 'AI & ML', 'Android & Kotlin', 'Web & Firebase', 'Community'];
export const EVENT_FORMATS: EventFormat[] = ['In-Person', 'Hybrid', 'Virtual'];
export const EVENT_STATUSES: EventStatus[] = ['upcoming', 'ongoing', 'past', 'cancelled'];
export const UPDATE_CATEGORIES: UpdateCategory[] = ['Announcement', 'Event Recap', 'Call for Speakers', 'Campus Notice', 'Resource'];
export const YEARS_OF_STUDY: YearOfStudy[] = ['1st Year', '2nd Year', '3rd Year', '4th Year', 'Faculty / Alumni'];
export const MVGR_DEPARTMENTS = ['CSE', 'IT', 'AI & DS', 'ECE', 'EEE', 'Mechanical', 'Civil', 'MCA / M.Tech'];

export const BLUEPRINT_LIMITS = {
  event: {
    titleMin: 3,
    titleMax: 120,
    slugPattern: /^[a-z0-9-]+$/,
    summaryMin: 10,
    summaryMax: 280,
    descriptionMin: 10,
    descriptionMax: 4000,
    venueMin: 2,
    venueMax: 160,
    capacityMin: 1,
    capacityMax: 2000,
    speakerNameMin: 2,
    speakerNameMax: 100,
    speakerRoleMin: 2,
    speakerRoleMax: 120,
    agendaMaxItems: 10,
    agendaItemMaxLen: 160,
    imageMaxLength: 750000,
  },
  update: {
    titleMin: 3,
    titleMax: 140,
    excerptMin: 10,
    excerptMax: 300,
    bodyMin: 10,
    bodyMax: 5000,
    authorNameMin: 2,
    authorNameMax: 100,
    authorRoleMin: 2,
    authorRoleMax: 100,
  },
  rsvp: {
    displayNameMin: 2,
    displayNameMax: 100,
    departmentMin: 2,
    departmentMax: 60,
  },
  member: {
    displayNameMin: 2,
    displayNameMax: 100,
    departmentMin: 2,
    departmentMax: 60,
    interestsMax: 5,
    rollNumberMin: 2,
    rollNumberMax: 30,
  },
  certificateTemplate: {
    imageMaxLength: 750000,
    aspectMin: 200,
    aspectMax: 4000,
    fieldsMax: 6,
  },
  issuedCertificate: {
    codeMin: 4,
    codeMax: 40,
    studentNameMin: 2,
    studentNameMax: 100,
    departmentMin: 2,
    departmentMax: 60,
    eventTitleMin: 3,
    eventTitleMax: 120,
    eventDateMin: 4,
    eventDateMax: 40,
  },
  checkIn: {
    codeMin: 8,
    codeMax: 64,
  },
  feedback: {
    ratingMin: 1,
    ratingMax: 5,
    commentMin: 5,
    commentMax: 1000,
  },
} as const;

export interface CampusEvent {
  id: string;
  title: string;
  slug: string;
  summary: string;
  description: string;
  eventType: EventType;
  track: TechTrack;
  format: EventFormat;
  venue: string;
  startDate: string;
  endDate: string;
  capacity: number;
  rsvpCount: number;
  status: EventStatus;
  imageKey: string;
  speakerName: string;
  speakerRole: string;
  agenda: string[];
  authorId: string;
  isStarterPreview?: boolean;
}

export interface EventRsvp {
  id: string;
  userId: string;
  eventId: string;
  displayName: string;
  department: string;
  yearOfStudy: YearOfStudy;
  status: 'confirmed';
}

export interface EventWaitlistEntry {
  id: string;
  userId: string;
  eventId: string;
  displayName: string;
  department: string;
  yearOfStudy: YearOfStudy;
  status: 'waiting';
  joinedAtMs: number;
}

export interface EventAttendance {
  id: string;
  userId: string;
  eventId: string;
  displayName: string;
  department: string;
  yearOfStudy: YearOfStudy;
  checkInCode: string;
  method: 'qr-scan' | 'organizer';
  checkedInAtMs: number;
}

export interface EventFeedback {
  id: string;
  userId: string;
  eventId: string;
  displayName: string;
  department: string;
  yearOfStudy: YearOfStudy;
  rating: number;
  comment: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface CommunityUpdate {
  id: string;
  title: string;
  excerpt: string;
  body: string;
  category: UpdateCategory;
  pinned: boolean;
  isPublished: boolean;
  authorId: string;
  authorName: string;
  authorRole: string;
  publishedAt: string;
  isStarterPreview?: boolean;
}

export interface Organizer {
  id: string;
  name: string;
  role: string;
  track: string;
  department: string;
  year: string;
  bio: string;
  linkedinUrl: string;
  active: boolean;
  order: number;
  isStarterPreview?: boolean;
}

export interface ChapterMember {
  userId: string;
  displayName: string;
  department: string;
  yearOfStudy: YearOfStudy;
  interests: TechTrack[];
  role: 'member' | 'organizer';
}

export interface OrganizerAdminRecord {
  email: string;
  role: 'organizer';
}

export interface MemberPrivateInfo {
  email: string;
  rollNumber: string;
}

export type CertificateFieldKey =
  | 'studentName'
  | 'eventTitle'
  | 'eventDate'
  | 'department'
  | 'certificateCode';

export type CertificateFontFamily =
  | 'Plus Jakarta Sans'
  | 'Outfit'
  | 'Georgia'
  | 'JetBrains Mono';

export type CertificateTextAlign = 'left' | 'center' | 'right';
export type CertificateFontWeight = '400' | '600' | '700';

export interface CertificateFieldConfig {
  key: CertificateFieldKey;
  label: string;
  enabled: boolean;
  xPct: number;
  yPct: number;
  fontSize: number;
  color: string;
  fontFamily: CertificateFontFamily;
  fontWeight: CertificateFontWeight;
  align: CertificateTextAlign;
}

export interface CertificateTemplate {
  eventId: string;
  templateImage: string;
  aspectWidth: number;
  aspectHeight: number;
  fields: CertificateFieldConfig[];
  updatedBy: string;
}

export interface IssuedCertificate {
  id: string;
  eventId: string;
  userId: string;
  certificateCode: string;
  studentName: string;
  department: string;
  yearOfStudy: YearOfStudy;
  eventTitle: string;
  eventDate: string;
  issuedBy: string;
}

export const DEFAULT_CERTIFICATE_FIELDS: CertificateFieldConfig[] = [
  {
    key: 'studentName',
    label: 'Student Name',
    enabled: true,
    xPct: 50,
    yPct: 47,
    fontSize: 44,
    color: '#0F172A',
    fontFamily: 'Outfit',
    fontWeight: '700',
    align: 'center',
  },
  {
    key: 'eventTitle',
    label: 'Event Title',
    enabled: true,
    xPct: 50,
    yPct: 65,
    fontSize: 22,
    color: '#1A73E8',
    fontFamily: 'Plus Jakarta Sans',
    fontWeight: '700',
    align: 'center',
  },
  {
    key: 'department',
    label: 'Department & Year',
    enabled: true,
    xPct: 50,
    yPct: 72,
    fontSize: 15,
    color: '#475569',
    fontFamily: 'Plus Jakarta Sans',
    fontWeight: '400',
    align: 'center',
  },
  {
    key: 'eventDate',
    label: 'Event Date',
    enabled: true,
    xPct: 50,
    yPct: 77,
    fontSize: 14,
    color: '#64748B',
    fontFamily: 'JetBrains Mono',
    fontWeight: '600',
    align: 'center',
  },
  {
    key: 'certificateCode',
    label: 'Certificate ID',
    enabled: true,
    xPct: 88,
    yPct: 89,
    fontSize: 12,
    color: '#475569',
    fontFamily: 'JetBrains Mono',
    fontWeight: '600',
    align: 'right',
  },
];

