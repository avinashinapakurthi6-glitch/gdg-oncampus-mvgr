/**
 * Phase 0 Dirty Dozen Security Rule Verification Harness
 * Run against Firebase Emulator Suite (@firebase/rules-unit-testing) when emulator is active.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  collectionPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  auth: { uid: string; email?: string; email_verified?: boolean } | null;
  payload?: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_TESTS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unverified email user RSVP blocked',
    collectionPath: 'events/mvgr-cloud-study-jam-2026/rsvps/uid_1',
    operation: 'create',
    auth: { uid: 'uid_1', email: 'student@mvgrce.edu.in', email_verified: false },
    payload: {
      userId: 'uid_1',
      eventId: 'mvgr-cloud-study-jam-2026',
      displayName: 'Test Student',
      department: 'CSE',
      yearOfStudy: '3rd Year',
      status: 'confirmed',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Identity spoofing on RSVP document blocked',
    collectionPath: 'events/mvgr-cloud-study-jam-2026/rsvps/uid_2',
    operation: 'create',
    auth: { uid: 'uid_1', email: 'student@mvgrce.edu.in', email_verified: true },
    payload: {
      userId: 'uid_2',
      eventId: 'mvgr-cloud-study-jam-2026',
      displayName: 'Spoofed Student',
      department: 'CSE',
      yearOfStudy: '3rd Year',
      status: 'confirmed',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Non-atomic RSVP without event rsvpCount increment blocked',
    collectionPath: 'events/mvgr-cloud-study-jam-2026/rsvps/uid_1',
    operation: 'create',
    auth: { uid: 'uid_1', email: 'student@mvgrce.edu.in', email_verified: true },
    payload: {
      userId: 'uid_1',
      eventId: 'mvgr-cloud-study-jam-2026',
      displayName: 'Non Atomic',
      department: 'IT',
      yearOfStudy: '2nd Year',
      status: 'confirmed',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Shadow field injection on member profile blocked',
    collectionPath: 'members/uid_1',
    operation: 'create',
    auth: { uid: 'uid_1', email: 'student@mvgrce.edu.in', email_verified: true },
    payload: {
      userId: 'uid_1',
      displayName: 'Test Student',
      department: 'CSE',
      yearOfStudy: '3rd Year',
      interests: ['Cloud & DevOps'],
      role: 'member',
      isVerified: true,
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Self-assigned admin role escalation blocked',
    collectionPath: 'admins/uid_1',
    operation: 'create',
    auth: { uid: 'uid_1', email: 'student@mvgrce.edu.in', email_verified: true },
    payload: { email: 'student@mvgrce.edu.in', role: 'organizer' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Client-forged createdAt timestamp blocked',
    collectionPath: 'members/uid_1',
    operation: 'create',
    auth: { uid: 'uid_1', email: 'student@mvgrce.edu.in', email_verified: true },
    payload: {
      userId: 'uid_1',
      displayName: 'Forged Time',
      department: 'CSE',
      yearOfStudy: '3rd Year',
      interests: ['AI & ML'],
      role: 'member',
      createdAt: '2020-01-01T00:00:00Z',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Cross-user PII read blocked',
    collectionPath: 'members/uid_1/private/info',
    operation: 'get',
    auth: { uid: 'uid_2', email: 'other@mvgrce.edu.in', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Non-admin list scraping on members blocked',
    collectionPath: 'members',
    operation: 'list',
    auth: { uid: 'uid_2', email: 'other@mvgrce.edu.in', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Terminal state mutation on past event blocked',
    collectionPath: 'events/mvgr-devfest-campus-kickoff',
    operation: 'update',
    auth: { uid: 'uid_1', email: 'student@mvgrce.edu.in', email_verified: true },
    payload: { rsvpCount: 999 },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Path ID poisoning blocked',
    collectionPath: 'events/invalid$id!with*badchars',
    operation: 'create',
    auth: { uid: 'admin_1', email: 'avinashinapakurthi6@gmail.com', email_verified: true },
    payload: { title: 'Bad ID' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Value poisoning oversized string blocked',
    collectionPath: 'members/uid_1',
    operation: 'create',
    auth: { uid: 'uid_1', email: 'student@mvgrce.edu.in', email_verified: true },
    payload: {
      userId: 'uid_1',
      displayName: 'A'.repeat(2000),
      department: 'CSE',
      yearOfStudy: '3rd Year',
      interests: ['Web & Firebase'],
      role: 'member',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Unverified admin email spoof blocked',
    collectionPath: 'events/spoofed-event',
    operation: 'create',
    auth: { uid: 'spoof_1', email: 'avinashinapakurthi6@gmail.com', email_verified: false },
    payload: { title: 'Spoofed Admin Event' },
    expectedResult: 'PERMISSION_DENIED',
  },
];
