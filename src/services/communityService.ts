import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  increment,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { STARTER_EVENTS, STARTER_ORGANIZERS, STARTER_UPDATES } from '../data/starterChapterData';
import { generateCertificateCode, PRESET_MVGR_CLASSIC } from '../lib/certificateGenerator';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  ORGANIZER_ADMIN_EMAILS,
} from '../lib/firebase';
import {
  BLUEPRINT_LIMITS,
  DEFAULT_CERTIFICATE_FIELDS,
  YEARS_OF_STUDY,
  type CampusEvent,
  type CertificateFieldConfig,
  type CertificateTemplate,
  type ChapterMember,
  type CommunityUpdate,
  type EventAttendance,
  type EventFeedback,
  type EventFormat,
  type EventRsvp,
  type EventStatus,
  type EventType,
  type EventWaitlistEntry,
  type IssuedCertificate,
  type MemberPrivateInfo,
  type Organizer,
  type TechTrack,
  type UpdateCategory,
  type YearOfStudy,
} from '../types/community';

function sanitizeId(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
  return cleaned.length >= 3 ? cleaned : `mvgr-${Date.now()}`;
}

function clampString(val: string, maxLen: number): string {
  return val.trim().slice(0, maxLen);
}

function readDateField(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value && typeof (value as { toDate?: () => Date }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  return '';
}

export function subscribeEvents(
  onData: (events: CampusEvent[]) => void,
  isAdmin: boolean
): Unsubscribe {
  const eventsRef = collection(db, 'events');
  const q = isAdmin
    ? query(eventsRef)
    : query(eventsRef, where('status', 'in', ['upcoming', 'ongoing', 'past']));

  return onSnapshot(
    q,
    (snap) => {
      const items: CampusEvent[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            title: String(data.title ?? ''),
            slug: String(data.slug ?? d.id),
            summary: String(data.summary ?? ''),
            description: String(data.description ?? ''),
            eventType: (data.eventType as EventType) ?? 'Workshop',
            track: (data.track as TechTrack) ?? 'Community',
            format: (data.format as EventFormat) ?? 'In-Person',
            venue: String(data.venue ?? ''),
            startDate: readDateField(data.startDate),
            endDate: readDateField(data.endDate),
            capacity: Number(data.capacity ?? 100),
            rsvpCount: Number(data.rsvpCount ?? 0),
            status: (data.status as EventStatus) ?? 'upcoming',
            imageKey: String(data.imageKey ?? 'summit'),
            speakerName: String(data.speakerName ?? ''),
            speakerRole: String(data.speakerRole ?? ''),
            agenda: Array.isArray(data.agenda) ? data.agenda.map(String) : [],
            authorId: String(data.authorId ?? ''),
          };
        })
        .sort((a, b) => a.startDate.localeCompare(b.startDate));
      onData(items);
    },
    (error) => console.error('Events subscription error:', error)
  );
}

export function subscribeUpdates(
  onData: (updates: CommunityUpdate[]) => void,
  isAdmin: boolean
): Unsubscribe {
  const updatesRef = collection(db, 'updates');
  const q = isAdmin ? query(updatesRef) : query(updatesRef, where('isPublished', '==', true));

  return onSnapshot(
    q,
    (snap) => {
      const items: CommunityUpdate[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            title: String(data.title ?? ''),
            excerpt: String(data.excerpt ?? ''),
            body: String(data.body ?? ''),
            category: (data.category as UpdateCategory) ?? 'Announcement',
            pinned: Boolean(data.pinned),
            isPublished: Boolean(data.isPublished),
            authorId: String(data.authorId ?? ''),
            authorName: String(data.authorName ?? ''),
            authorRole: String(data.authorRole ?? ''),
            publishedAt: readDateField(data.publishedAt ?? data.updatedAt ?? data.createdAt),
          };
        })
        .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
      onData(items);
    },
    (error) => console.error('Updates subscription error:', error)
  );
}

export async function fetchLiveUpdates(isBootstrapAdmin: boolean): Promise<CommunityUpdate[]> {
  const updatesRef = collection(db, 'updates');
  const q = isBootstrapAdmin ? query(updatesRef) : query(updatesRef, where('isPublished', '==', true));
  try {
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          title: String(data.title ?? ''),
          excerpt: String(data.excerpt ?? ''),
          body: String(data.body ?? ''),
          category: (data.category as UpdateCategory) ?? 'Announcement',
          pinned: Boolean(data.pinned),
          isPublished: Boolean(data.isPublished),
          authorId: String(data.authorId ?? ''),
          authorName: String(data.authorName ?? ''),
          authorRole: String(data.authorRole ?? ''),
          publishedAt: readDateField(data.publishedAt ?? data.updatedAt ?? data.createdAt),
        };
      })
      .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'updates');
  }
}

export function normalizePositionTitle(role: string): string {
  const cleaned = role.replace(/\s+#?\d+$/, '').trim();
  return cleaned.length >= 2 ? cleaned : role.trim();
}

export function subscribeOrganizers(
  onData: (organizers: Organizer[]) => void,
  isAdmin: boolean
): Unsubscribe {
  const orgRef = collection(db, 'organizers');
  const q = isAdmin ? query(orgRef) : query(orgRef, where('active', '==', true));

  return onSnapshot(
    q,
    (snap) => {
      const items: Organizer[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            name: String(data.name ?? ''),
            role: normalizePositionTitle(String(data.role ?? '')),
            track: String(data.track ?? ''),
            department: String(data.department ?? ''),
            year: String(data.year ?? ''),
            bio: String(data.bio ?? ''),
            linkedinUrl: String(data.linkedinUrl ?? ''),
            active: Boolean(data.active),
            order: Number(data.order ?? 1),
          };
        })
        .sort((a, b) => a.order - b.order);
      onData(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'organizers')
  );
}

export async function fetchUserRsvpMap(
  eventIds: string[],
  userId: string
): Promise<Record<string, EventRsvp>> {
  const map: Record<string, EventRsvp> = {};
  await Promise.all(
    eventIds.map(async (eventId) => {
      const path = `events/${eventId}/rsvps/${userId}`;
      try {
        const snap = await getDoc(doc(db, 'events', eventId, 'rsvps', userId));
        if (snap.exists()) {
          const data = snap.data();
          map[eventId] = {
            id: snap.id,
            userId: String(data.userId),
            eventId: String(data.eventId),
            displayName: String(data.displayName),
            department: String(data.department),
            yearOfStudy: data.yearOfStudy as YearOfStudy,
            status: 'confirmed',
          };
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, path);
      }
    })
  );
  return map;
}

export async function fetchEventRsvps(eventId: string): Promise<EventRsvp[]> {
  const path = `events/${eventId}/rsvps`;
  try {
    const snap = await getDocs(collection(db, 'events', eventId, 'rsvps'));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        userId: String(data.userId ?? d.id),
        eventId: String(data.eventId ?? eventId),
        displayName: String(data.displayName ?? ''),
        department: String(data.department ?? ''),
        yearOfStudy: data.yearOfStudy as YearOfStudy,
        status: 'confirmed',
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function submitAtomicRsvp(
  eventId: string,
  userId: string,
  payload: { displayName: string; department: string; yearOfStudy: YearOfStudy }
): Promise<void> {
  const rsvpPath = `events/${eventId}/rsvps/${userId}`;
  const displayName = clampString(payload.displayName, BLUEPRINT_LIMITS.rsvp.displayNameMax);
  const department = clampString(payload.department, BLUEPRINT_LIMITS.rsvp.departmentMax);
  if (displayName.length < BLUEPRINT_LIMITS.rsvp.displayNameMin) {
    throw new Error('Display name must be at least 2 characters.');
  }
  if (department.length < BLUEPRINT_LIMITS.rsvp.departmentMin) {
    throw new Error('Department must be at least 2 characters.');
  }

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'events', eventId, 'rsvps', userId), {
      userId,
      eventId,
      displayName,
      department,
      yearOfStudy: payload.yearOfStudy,
      status: 'confirmed',
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'events', eventId), {
      rsvpCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, rsvpPath);
  }
}

export async function cancelAtomicRsvp(eventId: string, userId: string): Promise<void> {
  const rsvpPath = `events/${eventId}/rsvps/${userId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'events', eventId, 'rsvps', userId));
    batch.update(doc(db, 'events', eventId), {
      rsvpCount: increment(-1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, rsvpPath);
  }
}

export async function fetchUserWaitlistMap(
  eventIds: string[],
  userId: string
): Promise<Record<string, EventWaitlistEntry>> {
  const map: Record<string, EventWaitlistEntry> = {};
  await Promise.all(
    eventIds.map(async (eventId) => {
      const path = `events/${eventId}/waitlist/${userId}`;
      try {
        const snap = await getDoc(doc(db, 'events', eventId, 'waitlist', userId));
        if (snap.exists()) {
          const data = snap.data();
          const joinedAtMs =
            typeof data.joinedAt?.toMillis === 'function' ? Number(data.joinedAt.toMillis()) : 0;
          map[eventId] = {
            id: snap.id,
            userId: String(data.userId ?? userId),
            eventId: String(data.eventId ?? eventId),
            displayName: String(data.displayName ?? ''),
            department: String(data.department ?? ''),
            yearOfStudy: data.yearOfStudy as YearOfStudy,
            status: 'waiting',
            joinedAtMs,
          };
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, path);
      }
    })
  );
  return map;
}

export async function fetchEventWaitlist(eventId: string): Promise<EventWaitlistEntry[]> {
  const path = `events/${eventId}/waitlist`;
  try {
    const snap = await getDocs(collection(db, 'events', eventId, 'waitlist'));
    return snap.docs
      .map((d) => {
        const data = d.data();
        const joinedAtMs =
          typeof data.joinedAt?.toMillis === 'function' ? Number(data.joinedAt.toMillis()) : 0;
        return {
          id: d.id,
          userId: String(data.userId ?? d.id),
          eventId: String(data.eventId ?? eventId),
          displayName: String(data.displayName ?? ''),
          department: String(data.department ?? ''),
          yearOfStudy: data.yearOfStudy as YearOfStudy,
          status: 'waiting' as const,
          joinedAtMs,
        };
      })
      .sort((a, b) => a.joinedAtMs - b.joinedAtMs || a.id.localeCompare(b.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function joinWaitlist(
  eventId: string,
  userId: string,
  payload: { displayName: string; department: string; yearOfStudy: YearOfStudy }
): Promise<void> {
  const waitlistPath = `events/${eventId}/waitlist/${userId}`;
  const displayName = clampString(payload.displayName, BLUEPRINT_LIMITS.rsvp.displayNameMax);
  const department = clampString(payload.department, BLUEPRINT_LIMITS.rsvp.departmentMax);
  if (displayName.length < BLUEPRINT_LIMITS.rsvp.displayNameMin) {
    throw new Error('Display name must be at least 2 characters.');
  }
  if (department.length < BLUEPRINT_LIMITS.rsvp.departmentMin) {
    throw new Error('Department must be at least 2 characters.');
  }

  try {
    await setDoc(doc(db, 'events', eventId, 'waitlist', userId), {
      userId,
      eventId,
      displayName,
      department,
      yearOfStudy: payload.yearOfStudy,
      status: 'waiting',
      joinedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, waitlistPath);
  }
}

export async function leaveWaitlist(eventId: string, userId: string): Promise<void> {
  const waitlistPath = `events/${eventId}/waitlist/${userId}`;
  try {
    await deleteDoc(doc(db, 'events', eventId, 'waitlist', userId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, waitlistPath);
  }
}

export async function promoteSelfFromWaitlist(
  eventId: string,
  userId: string,
  entry: EventWaitlistEntry
): Promise<void> {
  const rsvpPath = `events/${eventId}/rsvps/${userId}`;
  const displayName = clampString(entry.displayName, BLUEPRINT_LIMITS.rsvp.displayNameMax);
  const department = clampString(entry.department, BLUEPRINT_LIMITS.rsvp.departmentMax);
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'events', eventId, 'waitlist', userId));
    batch.set(doc(db, 'events', eventId, 'rsvps', userId), {
      userId,
      eventId,
      displayName: displayName.length >= 2 ? displayName : 'MVGR Student',
      department: department.length >= 2 ? department : 'CSE',
      yearOfStudy: entry.yearOfStudy || '3rd Year',
      status: 'confirmed',
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'events', eventId), {
      rsvpCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, rsvpPath);
  }
}

export async function promoteWaitlistedUsers(
  eventId: string,
  entries: EventWaitlistEntry[]
): Promise<number> {
  if (entries.length === 0) return 0;
  const path = `events/${eventId}/waitlist`;
  try {
    let promoted = 0;
    const chunkSize = 200;
    for (let i = 0; i < entries.length; i += chunkSize) {
      const chunk = entries.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      for (const entry of chunk) {
        const displayName = clampString(entry.displayName, BLUEPRINT_LIMITS.rsvp.displayNameMax);
        const department = clampString(entry.department, BLUEPRINT_LIMITS.rsvp.departmentMax);
        batch.delete(doc(db, 'events', eventId, 'waitlist', entry.userId));
        batch.set(doc(db, 'events', eventId, 'rsvps', entry.userId), {
          userId: entry.userId,
          eventId,
          displayName: displayName.length >= 2 ? displayName : 'MVGR Student',
          department: department.length >= 2 ? department : 'CSE',
          yearOfStudy: entry.yearOfStudy || '3rd Year',
          status: 'confirmed',
          createdAt: serverTimestamp(),
        });
        promoted += 1;
      }
      batch.update(doc(db, 'events', eventId), {
        rsvpCount: increment(chunk.length),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    }
    return promoted;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function adminRemoveRsvpAndAutoPromote(
  event: CampusEvent,
  rsvpUserId: string
): Promise<EventWaitlistEntry | null> {
  const path = `events/${event.id}/rsvps/${rsvpUserId}`;
  try {
    const waitlist = await fetchEventWaitlist(event.id);
    const canAutoPromote =
      waitlist.length > 0 && (event.status === 'upcoming' || event.status === 'ongoing');
    const batch = writeBatch(db);
    batch.delete(doc(db, 'events', event.id, 'rsvps', rsvpUserId));

    if (canAutoPromote) {
      const next = waitlist[0];
      const displayName = clampString(next.displayName, BLUEPRINT_LIMITS.rsvp.displayNameMax);
      const department = clampString(next.department, BLUEPRINT_LIMITS.rsvp.departmentMax);
      batch.delete(doc(db, 'events', event.id, 'waitlist', next.userId));
      batch.set(doc(db, 'events', event.id, 'rsvps', next.userId), {
        userId: next.userId,
        eventId: event.id,
        displayName: displayName.length >= 2 ? displayName : 'MVGR Student',
        department: department.length >= 2 ? department : 'CSE',
        yearOfStudy: next.yearOfStudy || '3rd Year',
        status: 'confirmed',
        createdAt: serverTimestamp(),
      });
      batch.update(doc(db, 'events', event.id), {
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      return next;
    }

    batch.update(doc(db, 'events', event.id), {
      rsvpCount: increment(-1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return null;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchMemberProfile(
  userId: string
): Promise<{ member: ChapterMember | null; privateInfo: MemberPrivateInfo | null }> {
  const memberPath = `members/${userId}`;
  const privatePath = `members/${userId}/private/info`;
  try {
    const [memberSnap, privateSnap] = await Promise.all([
      getDoc(doc(db, 'members', userId)),
      getDoc(doc(db, 'members', userId, 'private', 'info')),
    ]);

    const member: ChapterMember | null = memberSnap.exists()
      ? {
          userId: String(memberSnap.data().userId),
          displayName: String(memberSnap.data().displayName),
          department: String(memberSnap.data().department),
          yearOfStudy: memberSnap.data().yearOfStudy as YearOfStudy,
          interests: Array.isArray(memberSnap.data().interests)
            ? (memberSnap.data().interests as TechTrack[])
            : ['Web & Firebase'],
          role: memberSnap.data().role === 'organizer' ? 'organizer' : 'member',
        }
      : null;

    const privateInfo: MemberPrivateInfo | null = privateSnap.exists()
      ? {
          email: String(privateSnap.data().email),
          rollNumber: String(privateSnap.data().rollNumber),
        }
      : null;

    return { member, privateInfo };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `${memberPath} | ${privatePath}`);
  }
}

export async function saveMemberProfile(
  userId: string,
  payload: {
    displayName: string;
    department: string;
    yearOfStudy: YearOfStudy;
    interests: TechTrack[];
    email: string;
    rollNumber: string;
    role?: 'member' | 'organizer';
  },
  existsAlready: boolean
): Promise<void> {
  const path = `members/${userId}`;
  const displayName = clampString(payload.displayName, BLUEPRINT_LIMITS.member.displayNameMax);
  const department = clampString(payload.department, BLUEPRINT_LIMITS.member.departmentMax);
  const rollNumber = clampString(payload.rollNumber, BLUEPRINT_LIMITS.member.rollNumberMax);
  const email = clampString(payload.email, 160);
  const interests = payload.interests.slice(0, BLUEPRINT_LIMITS.member.interestsMax);
  const targetRole = payload.role === 'organizer' ? 'organizer' : 'member';

  if (displayName.length < 2 || department.length < 2 || rollNumber.length < 2 || interests.length < 1) {
    throw new Error('Please complete all required member fields and select at least 1 track.');
  }

  try {
    const batch = writeBatch(db);
    if (existsAlready) {
      const updateFields: Record<string, unknown> = {
        displayName,
        department,
        yearOfStudy: payload.yearOfStudy,
        interests,
        updatedAt: serverTimestamp(),
      };
      if (targetRole === 'organizer') {
        updateFields.role = 'organizer';
      }
      batch.update(doc(db, 'members', userId), updateFields);
    } else {
      batch.set(doc(db, 'members', userId), {
        userId,
        displayName,
        department,
        yearOfStudy: payload.yearOfStudy,
        interests,
        role: targetRole,
        joinedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(doc(db, 'members', userId, 'private', 'info'), {
      email,
      rollNumber,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchOrganizerRoleByEmail(email: string): Promise<boolean> {
  const normalized = email.trim().toLowerCase();
  if (!normalized || normalized === 'avinashinapakurthi6@gmail.com') return false;
  const path = `admins/${normalized}`;
  try {
    const snap = await getDoc(doc(db, 'admins', normalized));
    return snap.exists() && snap.data().role === 'organizer';
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function syncOrganizerEmailsToDb(): Promise<void> {
  const path = 'admins';
  try {
    const batch = writeBatch(db);
    for (const rawEmail of ORGANIZER_ADMIN_EMAILS) {
      const email = rawEmail.trim().toLowerCase();
      batch.set(doc(db, 'admins', email), {
        email,
        role: 'organizer',
        updatedAt: serverTimestamp(),
      });
    }
    batch.delete(doc(db, 'admins', 'avinashinapakurthi6@gmail.com'));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncOrganizerRolesInDb(): Promise<void> {
  try {
    const snap = await getDocs(collection(db, 'organizers'));
    if (snap.empty) return;
    const batch = writeBatch(db);
    let hasUpdates = false;
    snap.docs.forEach((d) => {
      if (!/^[a-zA-Z0-9_-]{1,128}$/.test(d.id)) return;
      const data = d.data();
      const createdAt = data.createdAt;
      if (!createdAt || typeof createdAt !== 'object' || typeof createdAt.toMillis !== 'function') {
        return;
      }
      const currentRole = String(data.role ?? '');
      const normalizedRole = normalizePositionTitle(currentRole);
      const hasLegacyFields = 'githubUrl' in data || Object.keys(data).some(
        (key) =>
          ![
            'name',
            'role',
            'track',
            'department',
            'year',
            'bio',
            'linkedinUrl',
            'active',
            'order',
            'createdAt',
            'updatedAt',
          ].includes(key)
      );
      if (!hasLegacyFields && (!currentRole || normalizedRole === currentRole)) {
        return;
      }

      const name = clampString(String(data.name ?? 'Organizer'), 100);
      const role = clampString(normalizedRole.length >= 2 ? normalizedRole : 'Organizer', 100);
      const track = clampString(String(data.track ?? 'Community'), 60);
      const department = clampString(String(data.department ?? 'MVGR On Campus'), 60);
      const year = clampString(String(data.year ?? '2026–27'), 30);
      const bioRaw = String(data.bio ?? 'GDG on Campus MVGR organizer.');
      const bio = clampString(bioRaw.length >= 5 ? bioRaw : 'GDG on Campus MVGR organizer.', 280);
      const linkedinUrl = clampString(String(data.linkedinUrl ?? ''), 200);
      const orderNum = Number(data.order ?? 1);
      const order = Number.isFinite(orderNum)
        ? Math.max(1, Math.min(100, Math.round(orderNum)))
        : 1;

      if (
        name.length < 2 ||
        role.length < 2 ||
        track.length < 2 ||
        department.length < 2 ||
        year.length < 2
      ) {
        return;
      }

      batch.set(doc(db, 'organizers', d.id), {
        name,
        role,
        track,
        department,
        year,
        bio,
        linkedinUrl,
        active: Boolean(data.active),
        order,
        createdAt,
        updatedAt: serverTimestamp(),
      });
      hasUpdates = true;
    });
    if (hasUpdates) {
      await batch.commit();
    }
  } catch (error) {
    console.warn('Skipped organizer directory cleanup:', error);
  }
}

export async function ensureOrganizerMemberRole(userId: string): Promise<void> {
  const path = `members/${userId}`;
  try {
    const snap = await getDoc(doc(db, 'members', userId));
    if (snap.exists() && snap.data().role !== 'organizer') {
      await updateDoc(doc(db, 'members', userId), {
        role: 'organizer',
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createOrUpdateEvent(
  input: Omit<CampusEvent, 'id' | 'slug' | 'authorId' | 'rsvpCount'> & {
    id?: string;
    rsvpCount?: number;
  }
): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required.');

  const slug = sanitizeId(input.title);
  const eventId = input.id ? input.id.trim() : slug;
  const path = `events/${eventId}`;

  const cleanAgenda = input.agenda
    .map((line) => clampString(line, BLUEPRINT_LIMITS.event.agendaItemMaxLen))
    .filter((line) => line.length > 0)
    .slice(0, BLUEPRINT_LIMITS.event.agendaMaxItems);

  if (cleanAgenda.length === 0) {
    cleanAgenda.push('Session overview & live Q&A');
  }

  const rawImage = (input.imageKey || '').trim();
  if (rawImage.length > BLUEPRINT_LIMITS.event.imageMaxLength) {
    throw new Error('Event cover image exceeds maximum size. Please choose a smaller image.');
  }
  const normalizedImageKey =
    rawImage.startsWith('data:image/') ||
    rawImage.startsWith('https://') ||
    rawImage.startsWith('http://')
      ? rawImage
      : 'none';

  const basePayload = {
    title: clampString(input.title, BLUEPRINT_LIMITS.event.titleMax),
    slug,
    summary: clampString(input.summary, BLUEPRINT_LIMITS.event.summaryMax),
    description: clampString(input.description, BLUEPRINT_LIMITS.event.descriptionMax),
    eventType: input.eventType,
    track: input.track,
    format: input.format,
    venue: clampString(input.venue, BLUEPRINT_LIMITS.event.venueMax),
    startDate: clampString(input.startDate, 40),
    endDate: clampString(input.endDate, 40),
    capacity: Math.max(1, Math.min(2000, Math.round(input.capacity))),
    status: input.status,
    imageKey: normalizedImageKey,
    speakerName: clampString(input.speakerName, BLUEPRINT_LIMITS.event.speakerNameMax),
    speakerRole: clampString(input.speakerRole, BLUEPRINT_LIMITS.event.speakerRoleMax),
    agenda: cleanAgenda,
  };

  try {
    if (input.id) {
      await updateDoc(doc(db, 'events', eventId), {
        ...basePayload,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'events', eventId), {
        ...basePayload,
        rsvpCount: 0,
        authorId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return eventId;
  } catch (error) {
    handleFirestoreError(error, input.id ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function removeEvent(eventId: string): Promise<void> {
  const path = `events/${eventId}`;
  try {
    await deleteDoc(doc(db, 'events', eventId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createOrUpdateUpdate(
  input: Omit<CommunityUpdate, 'id' | 'authorId'> & { id?: string }
): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required.');

  const updateId = input.id ? input.id.trim() : sanitizeId(`${input.title}-${Date.now().toString().slice(-4)}`);
  const path = `updates/${updateId}`;

  const basePayload = {
    title: clampString(input.title, BLUEPRINT_LIMITS.update.titleMax),
    excerpt: clampString(input.excerpt, BLUEPRINT_LIMITS.update.excerptMax),
    body: clampString(input.body, BLUEPRINT_LIMITS.update.bodyMax),
    category: input.category,
    pinned: Boolean(input.pinned),
    isPublished: Boolean(input.isPublished),
    authorName: clampString(input.authorName, BLUEPRINT_LIMITS.update.authorNameMax),
    authorRole: clampString(input.authorRole, BLUEPRINT_LIMITS.update.authorRoleMax),
    publishedAt: clampString(input.publishedAt, 40),
  };

  try {
    if (input.id) {
      await updateDoc(doc(db, 'updates', updateId), {
        ...basePayload,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'updates', updateId), {
        ...basePayload,
        authorId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return updateId;
  } catch (error) {
    handleFirestoreError(error, input.id ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function removeUpdate(updateId: string): Promise<void> {
  const path = `updates/${updateId}`;
  try {
    await deleteDoc(doc(db, 'updates', updateId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createOrUpdateOrganizer(
  input: Omit<Organizer, 'id'> & { id?: string }
): Promise<string> {
  const orgId = input.id ? input.id.trim() : sanitizeId(input.name);
  const path = `organizers/${orgId}`;

  const basePayload = {
    name: clampString(input.name, 100),
    role: clampString(normalizePositionTitle(input.role), 100),
    track: clampString(input.track, 60),
    department: clampString(input.department, 60),
    year: clampString(input.year, 30),
    bio: clampString(input.bio, 280),
    linkedinUrl: clampString(input.linkedinUrl, 200),
    active: Boolean(input.active),
    order: Math.max(1, Math.min(100, Math.round(input.order))),
  };

  try {
    if (input.id) {
      await updateDoc(doc(db, 'organizers', orgId), {
        ...basePayload,
        githubUrl: deleteField(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'organizers', orgId), {
        ...basePayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return orgId;
  } catch (error) {
    handleFirestoreError(error, input.id ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function removeOrganizer(organizerId: string): Promise<void> {
  const path = `organizers/${organizerId}`;
  try {
    await deleteDoc(doc(db, 'organizers', organizerId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function seedStarterCatalog(): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Organizer authentication required.');

  try {
    const batch = writeBatch(db);

    for (const ev of STARTER_EVENTS) {
      const { id, isStarterPreview: _preview, ...rest } = ev;
      batch.set(doc(db, 'events', id), {
        ...rest,
        rsvpCount: ev.status === 'past' ? ev.rsvpCount : 0,
        authorId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const upd of STARTER_UPDATES) {
      const { id, isStarterPreview: _preview, ...rest } = upd;
      batch.set(doc(db, 'updates', id), {
        ...rest,
        authorId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const org of STARTER_ORGANIZERS) {
      const { id, isStarterPreview: _preview, ...rest } = org;
      batch.set(doc(db, 'organizers', id), {
        ...rest,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const rawEmail of ORGANIZER_ADMIN_EMAILS) {
      const email = rawEmail.trim().toLowerCase();
      batch.set(doc(db, 'admins', email), {
        email,
        role: 'organizer',
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'events | updates | organizers | admins');
  }
}

function normalizeCertificateFields(rawFields: unknown): CertificateFieldConfig[] {
  if (!Array.isArray(rawFields) || rawFields.length === 0) {
    return DEFAULT_CERTIFICATE_FIELDS.map((f) => ({ ...f }));
  }
  return rawFields.slice(0, BLUEPRINT_LIMITS.certificateTemplate.fieldsMax).map((item, idx) => {
    const f = (item ?? {}) as Partial<CertificateFieldConfig>;
    const fallback = DEFAULT_CERTIFICATE_FIELDS[idx] || DEFAULT_CERTIFICATE_FIELDS[0];
    return {
      key: f.key || fallback.key,
      label: clampString(String(f.label || fallback.label), 40),
      enabled: typeof f.enabled === 'boolean' ? f.enabled : fallback.enabled,
      xPct: Number.isFinite(Number(f.xPct)) ? Math.max(0, Math.min(100, Number(f.xPct))) : fallback.xPct,
      yPct: Number.isFinite(Number(f.yPct)) ? Math.max(0, Math.min(100, Number(f.yPct))) : fallback.yPct,
      fontSize: Number.isFinite(Number(f.fontSize))
        ? Math.max(8, Math.min(120, Number(f.fontSize)))
        : fallback.fontSize,
      color: typeof f.color === 'string' && f.color.trim() ? f.color.trim().slice(0, 20) : fallback.color,
      fontFamily: f.fontFamily || fallback.fontFamily,
      fontWeight: f.fontWeight || fallback.fontWeight,
      align: f.align || fallback.align,
    };
  });
}

export async function fetchCertificateTemplate(
  eventId: string
): Promise<CertificateTemplate | null> {
  const path = `certificateTemplates/${eventId}`;
  try {
    const snap = await getDoc(doc(db, 'certificateTemplates', eventId));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      eventId: String(data.eventId ?? eventId),
      templateImage: String(data.templateImage ?? PRESET_MVGR_CLASSIC),
      aspectWidth: Number(data.aspectWidth ?? 1600),
      aspectHeight: Number(data.aspectHeight ?? 1131),
      fields: normalizeCertificateFields(data.fields),
      updatedBy: String(data.updatedBy ?? ''),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveCertificateTemplate(
  eventId: string,
  payload: Omit<CertificateTemplate, 'eventId' | 'updatedBy'>
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Organizer authentication required.');
  const path = `certificateTemplates/${eventId}`;

  const templateImage =
    payload.templateImage.length >= 5 &&
    payload.templateImage.length <= BLUEPRINT_LIMITS.certificateTemplate.imageMaxLength
      ? payload.templateImage
      : PRESET_MVGR_CLASSIC;

  const cleanFields = normalizeCertificateFields(payload.fields);
  if (cleanFields.length === 0) {
    throw new Error('At least one certificate field configuration is required.');
  }

  const aspectWidth = Math.max(
    BLUEPRINT_LIMITS.certificateTemplate.aspectMin,
    Math.min(BLUEPRINT_LIMITS.certificateTemplate.aspectMax, Math.round(payload.aspectWidth || 1600))
  );
  const aspectHeight = Math.max(
    BLUEPRINT_LIMITS.certificateTemplate.aspectMin,
    Math.min(BLUEPRINT_LIMITS.certificateTemplate.aspectMax, Math.round(payload.aspectHeight || 1131))
  );

  try {
    await setDoc(doc(db, 'certificateTemplates', eventId), {
      eventId,
      templateImage,
      aspectWidth,
      aspectHeight,
      fields: cleanFields,
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCertificateTemplate(eventId: string): Promise<void> {
  const path = `certificateTemplates/${eventId}`;
  try {
    await deleteDoc(doc(db, 'certificateTemplates', eventId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchEventCertificates(eventId: string): Promise<IssuedCertificate[]> {
  const path = `events/${eventId}/certificates`;
  try {
    const snap = await getDocs(collection(db, 'events', eventId, 'certificates'));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        eventId: String(data.eventId ?? eventId),
        userId: String(data.userId ?? d.id),
        certificateCode: String(data.certificateCode ?? ''),
        studentName: String(data.studentName ?? ''),
        department: String(data.department ?? ''),
        yearOfStudy: (data.yearOfStudy as YearOfStudy) ?? '3rd Year',
        eventTitle: String(data.eventTitle ?? ''),
        eventDate: String(data.eventDate ?? ''),
        issuedBy: String(data.issuedBy ?? ''),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchUserCertificatesMap(
  eventIds: string[],
  userId: string
): Promise<Record<string, IssuedCertificate>> {
  const map: Record<string, IssuedCertificate> = {};
  await Promise.all(
    eventIds.map(async (eventId) => {
      const path = `events/${eventId}/certificates/${userId}`;
      try {
        const snap = await getDoc(doc(db, 'events', eventId, 'certificates', userId));
        if (snap.exists()) {
          const data = snap.data();
          map[eventId] = {
            id: snap.id,
            eventId: String(data.eventId ?? eventId),
            userId: String(data.userId ?? userId),
            certificateCode: String(data.certificateCode ?? ''),
            studentName: String(data.studentName ?? ''),
            department: String(data.department ?? ''),
            yearOfStudy: (data.yearOfStudy as YearOfStudy) ?? '3rd Year',
            eventTitle: String(data.eventTitle ?? ''),
            eventDate: String(data.eventDate ?? ''),
            issuedBy: String(data.issuedBy ?? ''),
          };
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, path);
      }
    })
  );
  return map;
}

function buildIssuedCertPayload(
  event: CampusEvent,
  rsvp: EventRsvp,
  issuedBy: string
) {
  const studentName = clampString(
    rsvp.displayName,
    BLUEPRINT_LIMITS.issuedCertificate.studentNameMax
  );
  const department = clampString(
    rsvp.department,
    BLUEPRINT_LIMITS.issuedCertificate.departmentMax
  );
  const eventTitle = clampString(
    event.title,
    BLUEPRINT_LIMITS.issuedCertificate.eventTitleMax
  );
  const eventDate = clampString(
    event.startDate,
    BLUEPRINT_LIMITS.issuedCertificate.eventDateMax
  );
  const certificateCode = clampString(
    generateCertificateCode(event.id, rsvp.userId),
    BLUEPRINT_LIMITS.issuedCertificate.codeMax
  );

  if (studentName.length < BLUEPRINT_LIMITS.issuedCertificate.studentNameMin) {
    throw new Error('Student name must be at least 2 characters.');
  }

  return {
    eventId: event.id,
    userId: rsvp.userId,
    certificateCode,
    studentName,
    department,
    yearOfStudy: rsvp.yearOfStudy,
    eventTitle,
    eventDate,
    issuedBy,
  };
}

export async function issueCertificate(
  event: CampusEvent,
  rsvp: EventRsvp
): Promise<IssuedCertificate> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Organizer authentication required.');
  const path = `events/${event.id}/certificates/${rsvp.userId}`;
  const payload = buildIssuedCertPayload(event, rsvp, uid);

  try {
    await setDoc(doc(db, 'events', event.id, 'certificates', rsvp.userId), {
      ...payload,
      issuedAt: serverTimestamp(),
    });
    return {
      id: rsvp.userId,
      ...payload,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function issueCertificatesBatch(
  event: CampusEvent,
  rsvps: EventRsvp[]
): Promise<number> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Organizer authentication required.');
  if (rsvps.length === 0) return 0;

  const path = `events/${event.id}/certificates`;
  try {
    let issuedCount = 0;
    const chunkSize = 400;
    for (let i = 0; i < rsvps.length; i += chunkSize) {
      const chunk = rsvps.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      for (const rsvp of chunk) {
        const payload = buildIssuedCertPayload(event, rsvp, uid);
        batch.set(doc(db, 'events', event.id, 'certificates', rsvp.userId), {
          ...payload,
          issuedAt: serverTimestamp(),
        });
        issuedCount += 1;
      }
      await batch.commit();
    }
    return issuedCount;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function revokeCertificate(eventId: string, userId: string): Promise<void> {
  const path = `events/${eventId}/certificates/${userId}`;
  try {
    await deleteDoc(doc(db, 'events', eventId, 'certificates', userId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function buildMemberPassCode(eventId: string, userId: string): string {
  const evPart = eventId
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '')
    .slice(0, 8) || 'EVENT';
  const uidPart = userId
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '')
    .slice(0, 8) || 'MEMBER';
  return `MVGR-${evPart}-${uidPart}`.slice(0, BLUEPRINT_LIMITS.checkIn.codeMax);
}

export function buildMemberPassQrPayload(eventId: string, userId: string): string {
  return JSON.stringify({
    app: 'gdg-mvgr-pass',
    eventId,
    userId,
    code: buildMemberPassCode(eventId, userId),
  });
}

export function parseMemberPassQrPayload(
  rawText: string,
  fallbackEventId?: string
): { eventId: string; userId: string; checkInCode: string } | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;

  try {
    const parsed = JSON.parse(trimmed) as {
      eventId?: unknown;
      userId?: unknown;
      code?: unknown;
    };
    if (
      typeof parsed.eventId === 'string' &&
      typeof parsed.userId === 'string' &&
      parsed.eventId.trim() &&
      parsed.userId.trim()
    ) {
      const eventId = parsed.eventId.trim();
      const userId = parsed.userId.trim();
      const code =
        typeof parsed.code === 'string' && parsed.code.trim().length >= 4
          ? parsed.code.trim().toUpperCase()
          : buildMemberPassCode(eventId, userId);
      return { eventId, userId, checkInCode: code };
    }
  } catch {
    // Fall through to URL or plain UID parsing
  }

  if (trimmed.includes('://') || trimmed.includes('eventId=')) {
    try {
      const url = new URL(trimmed.startsWith('http') ? trimmed : `https://mvgr.local/?${trimmed}`);
      const evId = url.searchParams.get('eventId')?.trim();
      const uid = url.searchParams.get('userId')?.trim();
      const code = url.searchParams.get('code')?.trim();
      if (evId && uid) {
        return {
          eventId: evId,
          userId: uid,
          checkInCode:
            code && code.length >= 4 ? code.toUpperCase() : buildMemberPassCode(evId, uid),
        };
      }
    } catch {
      // Ignore invalid URL
    }
  }

  if (
    fallbackEventId &&
    !/^MVGR-/i.test(trimmed) &&
    /^[a-zA-Z0-9_-]{4,128}$/.test(trimmed)
  ) {
    return {
      eventId: fallbackEventId,
      userId: trimmed,
      checkInCode: buildMemberPassCode(fallbackEventId, trimmed),
    };
  }

  return null;
}

export async function fetchSingleRsvp(
  eventId: string,
  userId: string
): Promise<EventRsvp | null> {
  const path = `events/${eventId}/rsvps/${userId}`;
  try {
    const snap = await getDoc(doc(db, 'events', eventId, 'rsvps', userId));
    if (snap.exists()) {
      const data = snap.data();
      return {
        id: snap.id,
        userId: String(data.userId ?? userId),
        eventId: String(data.eventId ?? eventId),
        displayName: String(data.displayName ?? ''),
        department: String(data.department ?? ''),
        yearOfStudy: data.yearOfStudy as YearOfStudy,
        status: 'confirmed',
      };
    }

    try {
      const qSnap = await getDocs(
        query(collection(db, 'events', eventId, 'rsvps'), where('userId', '==', userId))
      );
      if (!qSnap.empty) {
        const d = qSnap.docs[0];
        const data = d.data();
        return {
          id: d.id,
          userId: String(data.userId ?? userId),
          eventId: String(data.eventId ?? eventId),
          displayName: String(data.displayName ?? ''),
          department: String(data.department ?? ''),
          yearOfStudy: data.yearOfStudy as YearOfStudy,
          status: 'confirmed',
        };
      }
    } catch {
      return null;
    }
    return null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchSingleWaitlistEntry(
  eventId: string,
  userId: string
): Promise<EventWaitlistEntry | null> {
  const path = `events/${eventId}/waitlist/${userId}`;
  try {
    const snap = await getDoc(doc(db, 'events', eventId, 'waitlist', userId));
    if (!snap.exists()) return null;
    const data = snap.data();
    const joinedAtMs =
      typeof data.joinedAt?.toMillis === 'function' ? Number(data.joinedAt.toMillis()) : 0;
    return {
      id: snap.id,
      userId: String(data.userId ?? userId),
      eventId: String(data.eventId ?? eventId),
      displayName: String(data.displayName ?? ''),
      department: String(data.department ?? ''),
      yearOfStudy: data.yearOfStudy as YearOfStudy,
      status: 'waiting',
      joinedAtMs,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function findRsvpByPassCode(
  eventIds: string[],
  rawPassCode: string
): Promise<{ eventId: string; rsvp: EventRsvp; checkInCode: string } | null> {
  const normalizedCode = rawPassCode.trim().toUpperCase();
  if (!normalizedCode) return null;

  for (const eventId of eventIds) {
    const rsvps = await fetchEventRsvps(eventId);
    const match = rsvps.find(
      (r) => buildMemberPassCode(eventId, r.userId) === normalizedCode
    );
    if (match) {
      return { eventId, rsvp: match, checkInCode: normalizedCode };
    }
  }
  return null;
}

export async function fetchUserAttendanceMap(
  eventIds: string[],
  userId: string
): Promise<Record<string, EventAttendance>> {
  const map: Record<string, EventAttendance> = {};
  await Promise.all(
    eventIds.map(async (eventId) => {
      const path = `events/${eventId}/attendance/${userId}`;
      try {
        const snap = await getDoc(doc(db, 'events', eventId, 'attendance', userId));
        if (snap.exists()) {
          const data = snap.data();
          map[eventId] = {
            id: snap.id,
            userId: String(data.userId ?? userId),
            eventId: String(data.eventId ?? eventId),
            displayName: String(data.displayName ?? ''),
            department: String(data.department ?? ''),
            yearOfStudy: data.yearOfStudy as YearOfStudy,
            checkInCode: String(data.checkInCode ?? ''),
            method: data.method === 'organizer' ? 'organizer' : 'qr-scan',
            checkedInAtMs:
              typeof data.checkedInAt?.toMillis === 'function' ? Number(data.checkedInAt.toMillis()) : 0,
          };
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, path);
      }
    })
  );
  return map;
}

export async function fetchEventAttendanceList(eventId: string): Promise<EventAttendance[]> {
  const path = `events/${eventId}/attendance`;
  try {
    const snap = await getDocs(collection(db, 'events', eventId, 'attendance'));
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          userId: String(data.userId ?? d.id),
          eventId: String(data.eventId ?? eventId),
          displayName: String(data.displayName ?? ''),
          department: String(data.department ?? ''),
          yearOfStudy: data.yearOfStudy as YearOfStudy,
          checkInCode: String(data.checkInCode ?? ''),
          method: data.method === 'organizer' ? ('organizer' as const) : ('qr-scan' as const),
          checkedInAtMs:
            typeof data.checkedInAt?.toMillis === 'function' ? Number(data.checkedInAt.toMillis()) : 0,
        };
      })
      .sort((a, b) => a.checkedInAtMs - b.checkedInAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchSingleAttendance(
  eventId: string,
  userId: string
): Promise<EventAttendance | null> {
  const path = `events/${eventId}/attendance/${userId}`;
  try {
    const snap = await getDoc(doc(db, 'events', eventId, 'attendance', userId));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      id: snap.id,
      userId: String(data.userId ?? userId),
      eventId: String(data.eventId ?? eventId),
      displayName: String(data.displayName ?? ''),
      department: String(data.department ?? ''),
      yearOfStudy: data.yearOfStudy as YearOfStudy,
      checkInCode: String(data.checkInCode ?? ''),
      method: data.method === 'organizer' ? 'organizer' : 'qr-scan',
      checkedInAtMs:
        typeof data.checkedInAt?.toMillis === 'function' ? Number(data.checkedInAt.toMillis()) : 0,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function adminMarkAttendance(
  eventId: string,
  rsvp: EventRsvp,
  method: 'qr-scan' | 'organizer' = 'organizer',
  checkInCode?: string
): Promise<EventAttendance> {
  const path = `events/${eventId}/attendance/${rsvp.userId}`;
  const rawName = clampString(rsvp.displayName || '', BLUEPRINT_LIMITS.rsvp.displayNameMax);
  const rawDept = clampString(rsvp.department || '', BLUEPRINT_LIMITS.rsvp.departmentMax);
  const safeName = rawName.length >= 2 ? rawName : 'MVGR Student';
  const safeDept = rawDept.length >= 2 ? rawDept : 'CSE';
  const safeYear: YearOfStudy = YEARS_OF_STUDY.includes(rsvp.yearOfStudy)
    ? rsvp.yearOfStudy
    : '3rd Year';
  const finalCode = (checkInCode || buildMemberPassCode(eventId, rsvp.userId))
    .trim()
    .toUpperCase()
    .slice(0, BLUEPRINT_LIMITS.checkIn.codeMax);
  const safeCode = finalCode.length >= 4 ? finalCode : 'ORGANIZER';

  try {
    const ref = doc(db, 'events', eventId, 'attendance', rsvp.userId);
    await setDoc(ref, {
      userId: rsvp.userId,
      eventId,
      displayName: safeName,
      department: safeDept,
      yearOfStudy: safeYear,
      checkInCode: safeCode,
      method,
      checkedInAt: serverTimestamp(),
    });
    const verifiedSnap = await getDoc(ref);
    if (!verifiedSnap.exists()) {
      throw new Error('Attendance check-in could not be verified in Firestore.');
    }
    const stored = verifiedSnap.data();
    return {
      id: rsvp.userId,
      userId: rsvp.userId,
      eventId,
      displayName: String(stored.displayName ?? safeName),
      department: String(stored.department ?? safeDept),
      yearOfStudy: (stored.yearOfStudy as YearOfStudy) ?? safeYear,
      checkInCode: String(stored.checkInCode ?? safeCode),
      method: stored.method === 'organizer' ? 'organizer' : 'qr-scan',
      checkedInAtMs:
        typeof stored.checkedInAt?.toMillis === 'function'
          ? Number(stored.checkedInAt.toMillis())
          : Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function adminRemoveAttendance(eventId: string, userId: string): Promise<void> {
  const path = `events/${eventId}/attendance/${userId}`;
  try {
    await deleteDoc(doc(db, 'events', eventId, 'attendance', userId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchUserFeedbackMap(
  eventIds: string[],
  userId: string
): Promise<Record<string, EventFeedback>> {
  const map: Record<string, EventFeedback> = {};
  await Promise.all(
    eventIds.map(async (eventId) => {
      const path = `events/${eventId}/feedback/${userId}`;
      try {
        const snap = await getDoc(doc(db, 'events', eventId, 'feedback', userId));
        if (snap.exists()) {
          const data = snap.data();
          map[eventId] = {
            id: snap.id,
            userId: String(data.userId ?? userId),
            eventId: String(data.eventId ?? eventId),
            displayName: String(data.displayName ?? ''),
            department: String(data.department ?? ''),
            yearOfStudy: data.yearOfStudy as YearOfStudy,
            rating: Number(data.rating ?? 5),
            comment: String(data.comment ?? ''),
            createdAtMs:
              typeof data.createdAt?.toMillis === 'function' ? Number(data.createdAt.toMillis()) : 0,
            updatedAtMs:
              typeof data.updatedAt?.toMillis === 'function' ? Number(data.updatedAt.toMillis()) : 0,
          };
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, path);
      }
    })
  );
  return map;
}

export async function fetchEventFeedbackList(eventId: string): Promise<EventFeedback[]> {
  const path = `events/${eventId}/feedback`;
  try {
    const snap = await getDocs(collection(db, 'events', eventId, 'feedback'));
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          userId: String(data.userId ?? d.id),
          eventId: String(data.eventId ?? eventId),
          displayName: String(data.displayName ?? ''),
          department: String(data.department ?? ''),
          yearOfStudy: data.yearOfStudy as YearOfStudy,
          rating: Number(data.rating ?? 5),
          comment: String(data.comment ?? ''),
          createdAtMs:
            typeof data.createdAt?.toMillis === 'function' ? Number(data.createdAt.toMillis()) : 0,
          updatedAtMs:
            typeof data.updatedAt?.toMillis === 'function' ? Number(data.updatedAt.toMillis()) : 0,
        };
      })
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function submitEventFeedback(
  eventId: string,
  userId: string,
  payload: {
    displayName: string;
    department: string;
    yearOfStudy: YearOfStudy;
    rating: number;
    comment: string;
  },
  existingFeedback: EventFeedback | null
): Promise<EventFeedback> {
  const path = `events/${eventId}/feedback/${userId}`;
  const displayName = clampString(payload.displayName, BLUEPRINT_LIMITS.rsvp.displayNameMax);
  const department = clampString(payload.department, BLUEPRINT_LIMITS.rsvp.departmentMax);
  const comment = clampString(payload.comment, BLUEPRINT_LIMITS.feedback.commentMax);
  const rating = Math.max(
    BLUEPRINT_LIMITS.feedback.ratingMin,
    Math.min(BLUEPRINT_LIMITS.feedback.ratingMax, Math.round(payload.rating))
  );

  if (comment.length < BLUEPRINT_LIMITS.feedback.commentMin) {
    throw new Error('Please share at least 5 characters in your feedback comment.');
  }

  try {
    if (existingFeedback) {
      await updateDoc(doc(db, 'events', eventId, 'feedback', userId), {
        displayName: displayName.length >= 2 ? displayName : existingFeedback.displayName,
        department: department.length >= 2 ? department : existingFeedback.department,
        yearOfStudy: payload.yearOfStudy,
        rating,
        comment,
        updatedAt: serverTimestamp(),
      });
      return {
        ...existingFeedback,
        displayName: displayName.length >= 2 ? displayName : existingFeedback.displayName,
        department: department.length >= 2 ? department : existingFeedback.department,
        yearOfStudy: payload.yearOfStudy,
        rating,
        comment,
        updatedAtMs: Date.now(),
      };
    }

    await setDoc(doc(db, 'events', eventId, 'feedback', userId), {
      userId,
      eventId,
      displayName: displayName.length >= 2 ? displayName : 'MVGR Student',
      department: department.length >= 2 ? department : 'CSE',
      yearOfStudy: payload.yearOfStudy,
      rating,
      comment,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id: userId,
      userId,
      eventId,
      displayName: displayName.length >= 2 ? displayName : 'MVGR Student',
      department: department.length >= 2 ? department : 'CSE',
      yearOfStudy: payload.yearOfStudy,
      rating,
      comment,
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, existingFeedback ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export function subscribeMemberProfile(
  userId: string,
  onData: (member: ChapterMember | null) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'members', userId),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const data = snap.data();
      onData({
        userId: String(data.userId ?? userId),
        displayName: String(data.displayName ?? ''),
        department: String(data.department ?? ''),
        yearOfStudy: data.yearOfStudy as YearOfStudy,
        interests: Array.isArray(data.interests)
          ? (data.interests as TechTrack[])
          : ['Web & Firebase'],
        role: data.role === 'organizer' ? 'organizer' : 'member',
      });
    },
    (error) => console.error('Member profile subscription error:', error)
  );
}

export function subscribeUserEventStates(
  eventIds: string[],
  userId: string,
  callbacks: {
    onRsvps: (map: Record<string, EventRsvp>) => void;
    onWaitlists: (map: Record<string, EventWaitlistEntry>) => void;
    onAttendance: (map: Record<string, EventAttendance>) => void;
    onFeedbacks: (map: Record<string, EventFeedback>) => void;
    onCertificates: (map: Record<string, IssuedCertificate>) => void;
  }
): Unsubscribe {
  const rsvpMap: Record<string, EventRsvp> = {};
  const waitlistMap: Record<string, EventWaitlistEntry> = {};
  const attendanceMap: Record<string, EventAttendance> = {};
  const feedbackMap: Record<string, EventFeedback> = {};
  const certMap: Record<string, IssuedCertificate> = {};

  if (eventIds.length === 0) {
    callbacks.onRsvps({});
    callbacks.onWaitlists({});
    callbacks.onAttendance({});
    callbacks.onFeedbacks({});
    callbacks.onCertificates({});
    return () => {};
  }

  const unsubs: Unsubscribe[] = [];

  for (const eventId of eventIds) {
    unsubs.push(
      onSnapshot(
        doc(db, 'events', eventId, 'rsvps', userId),
        (snap) => {
          if (snap.exists()) {
            const data = snap.data();
            rsvpMap[eventId] = {
              id: snap.id,
              userId: String(data.userId ?? userId),
              eventId: String(data.eventId ?? eventId),
              displayName: String(data.displayName ?? ''),
              department: String(data.department ?? ''),
              yearOfStudy: data.yearOfStudy as YearOfStudy,
              status: 'confirmed',
            };
          } else {
            delete rsvpMap[eventId];
          }
          callbacks.onRsvps({ ...rsvpMap });
        },
        (err) => console.error(`User RSVP subscription error (${eventId}):`, err)
      )
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'events', eventId, 'waitlist', userId),
        (snap) => {
          if (snap.exists()) {
            const data = snap.data();
            waitlistMap[eventId] = {
              id: snap.id,
              userId: String(data.userId ?? userId),
              eventId: String(data.eventId ?? eventId),
              displayName: String(data.displayName ?? ''),
              department: String(data.department ?? ''),
              yearOfStudy: data.yearOfStudy as YearOfStudy,
              status: 'waiting',
              joinedAtMs:
                typeof data.joinedAt?.toMillis === 'function' ? Number(data.joinedAt.toMillis()) : 0,
            };
          } else {
            delete waitlistMap[eventId];
          }
          callbacks.onWaitlists({ ...waitlistMap });
        },
        (err) => console.error(`User waitlist subscription error (${eventId}):`, err)
      )
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'events', eventId, 'attendance', userId),
        (snap) => {
          if (snap.exists()) {
            const data = snap.data();
            attendanceMap[eventId] = {
              id: snap.id,
              userId: String(data.userId ?? userId),
              eventId: String(data.eventId ?? eventId),
              displayName: String(data.displayName ?? ''),
              department: String(data.department ?? ''),
              yearOfStudy: data.yearOfStudy as YearOfStudy,
              checkInCode: String(data.checkInCode ?? ''),
              method: data.method === 'organizer' ? 'organizer' : 'qr-scan',
              checkedInAtMs:
                typeof data.checkedInAt?.toMillis === 'function'
                  ? Number(data.checkedInAt.toMillis())
                  : 0,
            };
          } else {
            delete attendanceMap[eventId];
          }
          callbacks.onAttendance({ ...attendanceMap });
        },
        (err) => console.error(`User attendance subscription error (${eventId}):`, err)
      )
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'events', eventId, 'feedback', userId),
        (snap) => {
          if (snap.exists()) {
            const data = snap.data();
            feedbackMap[eventId] = {
              id: snap.id,
              userId: String(data.userId ?? userId),
              eventId: String(data.eventId ?? eventId),
              displayName: String(data.displayName ?? ''),
              department: String(data.department ?? ''),
              yearOfStudy: data.yearOfStudy as YearOfStudy,
              rating: Number(data.rating ?? 5),
              comment: String(data.comment ?? ''),
              createdAtMs:
                typeof data.createdAt?.toMillis === 'function'
                  ? Number(data.createdAt.toMillis())
                  : 0,
              updatedAtMs:
                typeof data.updatedAt?.toMillis === 'function'
                  ? Number(data.updatedAt.toMillis())
                  : 0,
            };
          } else {
            delete feedbackMap[eventId];
          }
          callbacks.onFeedbacks({ ...feedbackMap });
        },
        (err) => console.error(`User feedback subscription error (${eventId}):`, err)
      )
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'events', eventId, 'certificates', userId),
        (snap) => {
          if (snap.exists()) {
            const data = snap.data();
            certMap[eventId] = {
              id: snap.id,
              eventId: String(data.eventId ?? eventId),
              userId: String(data.userId ?? userId),
              certificateCode: String(data.certificateCode ?? ''),
              studentName: String(data.studentName ?? ''),
              department: String(data.department ?? ''),
              yearOfStudy: (data.yearOfStudy as YearOfStudy) ?? '3rd Year',
              eventTitle: String(data.eventTitle ?? ''),
              eventDate: String(data.eventDate ?? ''),
              issuedBy: String(data.issuedBy ?? ''),
            };
          } else {
            delete certMap[eventId];
          }
          callbacks.onCertificates({ ...certMap });
        },
        (err) => console.error(`User certificate subscription error (${eventId}):`, err)
      )
    );
  }

  return () => {
    for (const unsub of unsubs) {
      unsub();
    }
  };
}

export function subscribeEventRsvps(
  eventId: string,
  onData: (items: EventRsvp[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'events', eventId, 'rsvps'),
    (snap) => {
      onData(
        snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            userId: String(data.userId ?? d.id),
            eventId: String(data.eventId ?? eventId),
            displayName: String(data.displayName ?? ''),
            department: String(data.department ?? ''),
            yearOfStudy: data.yearOfStudy as YearOfStudy,
            status: 'confirmed',
          };
        })
      );
    },
    (err) => {
      console.error('Event RSVPs subscription error:', err);
      onError?.(err);
    }
  );
}

export function subscribeEventAttendanceList(
  eventId: string,
  onData: (items: EventAttendance[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'events', eventId, 'attendance'),
    (snap) => {
      onData(
        snap.docs
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              userId: String(data.userId ?? d.id),
              eventId: String(data.eventId ?? eventId),
              displayName: String(data.displayName ?? ''),
              department: String(data.department ?? ''),
              yearOfStudy: data.yearOfStudy as YearOfStudy,
              checkInCode: String(data.checkInCode ?? ''),
              method: data.method === 'organizer' ? ('organizer' as const) : ('qr-scan' as const),
              checkedInAtMs:
                typeof data.checkedInAt?.toMillis === 'function'
                  ? Number(data.checkedInAt.toMillis())
                  : 0,
            };
          })
          .sort((a, b) => a.checkedInAtMs - b.checkedInAtMs)
      );
    },
    (err) => {
      console.error('Event attendance subscription error:', err);
      onError?.(err);
    }
  );
}

export function subscribeEventFeedbackList(
  eventId: string,
  onData: (items: EventFeedback[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'events', eventId, 'feedback'),
    (snap) => {
      onData(
        snap.docs
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              userId: String(data.userId ?? d.id),
              eventId: String(data.eventId ?? eventId),
              displayName: String(data.displayName ?? ''),
              department: String(data.department ?? ''),
              yearOfStudy: data.yearOfStudy as YearOfStudy,
              rating: Number(data.rating ?? 5),
              comment: String(data.comment ?? ''),
              createdAtMs:
                typeof data.createdAt?.toMillis === 'function'
                  ? Number(data.createdAt.toMillis())
                  : 0,
              updatedAtMs:
                typeof data.updatedAt?.toMillis === 'function'
                  ? Number(data.updatedAt.toMillis())
                  : 0,
            };
          })
          .sort((a, b) => b.updatedAtMs - a.updatedAtMs)
      );
    },
    (err) => {
      console.error('Event feedback subscription error:', err);
      onError?.(err);
    }
  );
}

export function subscribeEventCertificates(
  eventId: string,
  onData: (items: IssuedCertificate[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'events', eventId, 'certificates'),
    (snap) => {
      onData(
        snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            eventId: String(data.eventId ?? eventId),
            userId: String(data.userId ?? d.id),
            certificateCode: String(data.certificateCode ?? ''),
            studentName: String(data.studentName ?? ''),
            department: String(data.department ?? ''),
            yearOfStudy: (data.yearOfStudy as YearOfStudy) ?? '3rd Year',
            eventTitle: String(data.eventTitle ?? ''),
            eventDate: String(data.eventDate ?? ''),
            issuedBy: String(data.issuedBy ?? ''),
          };
        })
      );
    },
    (err) => {
      console.error('Event certificates subscription error:', err);
      onError?.(err);
    }
  );
}

export function subscribeCertificateTemplate(
  eventId: string,
  onData: (template: CertificateTemplate | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'certificateTemplates', eventId),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const data = snap.data();
      onData({
        eventId: String(data.eventId ?? eventId),
        templateImage: String(data.templateImage ?? PRESET_MVGR_CLASSIC),
        aspectWidth: Number(data.aspectWidth ?? 1600),
        aspectHeight: Number(data.aspectHeight ?? 1131),
        fields: normalizeCertificateFields(data.fields),
        updatedBy: String(data.updatedBy ?? ''),
      });
    },
    (err) => {
      console.error('Certificate template subscription error:', err);
      onError?.(err);
    }
  );
}
