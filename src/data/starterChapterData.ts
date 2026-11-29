import type { CampusEvent, CommunityUpdate, Organizer } from '../types/community';

export const IMAGE_PRESETS: Record<string, { label: string; src: string }> = {
  summit: {
    label: 'Campus Auditorium & Dev Summit',
    src: '/src/assets/images/hero_mvgr_campus_summit_1795429612940.jpg',
  },
  cloud: {
    label: 'Cloud & Kubernetes Workshop',
    src: '/src/assets/images/event_cloud_study_jam_1795429613986.jpg',
  },
  android: {
    label: 'Android & Compose Lab',
    src: '/src/assets/images/event_android_compose_lab_1795429614065.jpg',
  },
  genai: {
    label: 'GenAI & Hackathon Collaboration',
    src: '/src/assets/images/event_genai_hackathon_1795429612650.jpg',
  },
};

export function resolveEventImage(imageKey: string): string {
  if (imageKey && IMAGE_PRESETS[imageKey]) {
    return IMAGE_PRESETS[imageKey].src;
  }
  if (imageKey && imageKey.startsWith('/src/assets/')) {
    return imageKey;
  }
  return IMAGE_PRESETS.summit.src;
}

export const STARTER_EVENTS: Omit<CampusEvent, 'authorId'>[] = [
  {
    id: 'mvgr-cloud-study-jam-2026',
    title: 'Cloud & Kubernetes Study Jam: Deploying Campus Microservices',
    slug: 'mvgr-cloud-study-jam-2026',
    summary:
      'Hands-on container orchestration lab taking a full-stack student app from Dockerfiles to managed Kubernetes clusters with live traffic routing.',
    description:
      'Join the MVGR Cloud & DevOps track for an intensive afternoon lab on containerization, Artifact Registry, and Cloud Run / Kubernetes Engine deployments. Bring your laptop with Docker Desktop or Cloud Shell access ready. Every participant receives guided lab credits and step-by-step architecture worksheets.',
    eventType: 'Study Jam',
    track: 'Cloud & DevOps',
    format: 'In-Person',
    venue: 'CS Seminar Hall, Admin Block · MVGR Campus',
    startDate: '2026-12-05T14:00:00+05:30',
    endDate: '2026-12-05T17:30:00+05:30',
    capacity: 120,
    rsvpCount: 0,
    status: 'upcoming',
    imageKey: 'cloud',
    speakerName: 'I Avinash',
    speakerRole: 'Technical Lead 1 · GDG on Campus MVGR',
    agenda: [
      '14:00 · Check-in & Cloud Shell environment setup',
      '14:25 · Containerizing Node.js & Python services cleanly',
      '15:15 · Deploying stateless workloads to Cloud Run & GKE',
      '16:30 · Observability, logs, and student Q&A',
    ],
    isStarterPreview: true,
  },
  {
    id: 'mvgr-build-with-ai-hackathon',
    title: 'Build with AI: MVGR 24-Hour Campus Prototype Sprint',
    slug: 'mvgr-build-with-ai-hackathon',
    summary:
      'Form teams of 2–4 students to ship practical campus utilities powered by Gemini API, structured tool calling, and real-time web frontends.',
    description:
      'Our flagship semester sprint returns to MVGR Central Auditorium. Teams will tackle real campus workflows — smart timetable assistants, placement prep evaluators, lab inventory trackers, and regional language study companions. Mentors from local engineering alumni and chapter leads will hold office hours throughout.',
    eventType: 'Hackathon',
    track: 'AI & ML',
    format: 'In-Person',
    venue: 'Central Auditorium · MVGR College of Engineering',
    startDate: '2026-12-12T09:30:00+05:30',
    endDate: '2026-12-13T15:00:00+05:30',
    capacity: 200,
    rsvpCount: 0,
    status: 'upcoming',
    imageKey: 'genai',
    speakerName: 'B.Siva Nandini & Core Team',
    speakerRole: 'Chapter Lead · GDG on Campus MVGR',
    agenda: [
      '09:30 · Problem statement release & team formation',
      '11:00 · Rapid prototyping workshop with Gemini SDK',
      '16:00 · Mentor architecture checkpoint',
      'Day 2 · Demo showcase & jury feedback',
    ],
    isStarterPreview: true,
  },
  {
    id: 'mvgr-compose-ui-camp',
    title: 'Kotlin & Jetpack Compose: Building Offline-First Campus Apps',
    slug: 'mvgr-compose-ui-camp',
    summary:
      'Practical mobile engineering workshop covering declarative UI state, Material 3 adaptive layouts, and Room local caching.',
    description:
      'Designed for 2nd and 3rd year students transitioning from XML layouts or starting Android development from scratch. We will build a working MVGR campus bus & mess schedule tracker with reactive state flows and clean navigation architecture.',
    eventType: 'Workshop',
    track: 'Android & Kotlin',
    format: 'Hybrid',
    venue: 'IT Innovation Lab 2 · MVGR Campus & Live Stream',
    startDate: '2026-12-19T10:00:00+05:30',
    endDate: '2026-12-19T13:00:00+05:30',
    capacity: 90,
    rsvpCount: 0,
    status: 'upcoming',
    imageKey: 'android',
    speakerName: 'Pontapalli Rohith',
    speakerRole: 'Technical Lead 2 · GDG on Campus MVGR',
    agenda: [
      '10:00 · Kotlin coroutines & state hoisting essentials',
      '10:45 · Building adaptive Material 3 list-detail screens',
      '11:45 · Local persistence with Room & offline sync',
      '12:30 · Code review & Play Console publishing guide',
    ],
    isStarterPreview: true,
  },
  {
    id: 'mvgr-devfest-campus-kickoff',
    title: 'MVGR DevChapter Kickoff & Open Source Orientation',
    slug: 'mvgr-devfest-campus-kickoff',
    summary:
      'Our opening semester townhall introducing the 2026–27 chapter roadmap, technical tracks, and GitHub open-source contribution sprints.',
    description:
      'Over 240 MVGR students across CSE, IT, AI & DS, and ECE gathered at the Main Auditorium for our semester kickoff. Sessions covered first pull requests, building a public engineering portfolio, and how to join any of our four specialized study groups.',
    eventType: 'Info Session',
    track: 'Community',
    format: 'In-Person',
    venue: 'Main Auditorium · MVGR Campus',
    startDate: '2026-10-18T14:30:00+05:30',
    endDate: '2026-10-18T17:00:00+05:30',
    capacity: 260,
    rsvpCount: 242,
    status: 'past',
    imageKey: 'summit',
    speakerName: 'B.Siva Nandini & I Avinash',
    speakerRole: 'Chapter Lead & Technical Lead · MVGR',
    agenda: [
      '14:30 · Chapter vision & semester event calendar',
      '15:15 · Git & open-source contribution walkthrough',
      '16:15 · Alumni engineering panel',
    ],
    isStarterPreview: true,
  },
];

export const STARTER_UPDATES: Omit<CommunityUpdate, 'authorId'>[] = [
  {
    id: 'upd-call-for-speakers-winter-2026',
    title: 'Call for Student Speakers: Winter Lightning Talks at MVGR',
    excerpt:
      'Submit a 10-minute lightning talk proposal on Web, Systems, AI, or Embedded tooling before December 8. First-time student speakers welcome.',
    body: 'We are opening speaker submissions for our December Winter Lightning Talks series at the CS Seminar Hall.\n\nIf you have built a side project, debugged an interesting compiler/network issue, deployed a production app for a student club, or explored a new framework this semester, we want to hear from you.\n\nTalk slots are 10 minutes + 5 minutes of Q&A. Core team mentors will pair with every selected student speaker for slide structure and dry runs. Reach out to any track lead or register at our next Wednesday meetup.',
    category: 'Call for Speakers',
    pinned: true,
    isPublished: true,
    authorName: 'B.Siva Nandini',
    authorRole: 'Chapter Lead · MVGR',
    publishedAt: '2026-11-20T10:00:00+05:30',
    isStarterPreview: true,
  },
  {
    id: 'upd-cloud-lab-prereqs',
    title: 'Pre-Workshop Checklist for Cloud & Kubernetes Study Jam',
    excerpt:
      'Please verify your student GitHub pack, Docker installation, and campus Wi-Fi credentials before Saturday afternoon.',
    body: 'To keep our 14:00 start smooth at the CS Seminar Hall, attendees confirmed for the Cloud & Kubernetes Study Jam should complete three quick checks beforehand:\n\n1. Ensure Git and Docker CLI (or Google Cloud Shell in Chrome) work from your terminal.\n2. Bring a charger and extension strip if your laptop battery is under 2 hours.\n3. Confirm your RSVP seat in the Events section so lab voucher codes are allocated to your badge.',
    category: 'Campus Notice',
    pinned: false,
    isPublished: true,
    authorName: 'K.Guru Mahesh',
    authorRole: 'Operations & Events Lead · MVGR',
    publishedAt: '2026-11-18T16:30:00+05:30',
    isStarterPreview: true,
  },
  {
    id: 'upd-kickoff-recap',
    title: 'Recap: 242 Students Joined Our Fall Open Source Orientation',
    excerpt:
      'Highlights, slide decks, and starter repository links from our opening townhall at MVGR Main Auditorium.',
    body: 'Thank you to everyone who packed the Main Auditorium for our Fall Kickoff! Over 240 students across all four years participated in the live Git branching exercise and signed up for track study groups.\n\nAll starter repositories, contribution guidelines, and recorded walkthrough notes have been indexed in our chapter GitHub organization. Next up: hands-on Cloud Study Jam and the 24-hour Build with AI prototype sprint.',
    category: 'Event Recap',
    pinned: false,
    isPublished: true,
    authorName: 'Srinidhi Sadhanala',
    authorRole: 'Community & Diversity Lead · MVGR',
    publishedAt: '2026-10-20T11:00:00+05:30',
    isStarterPreview: true,
  },
];

export const STARTER_ORGANIZERS: Organizer[] = [
  {
    id: 'org-b-siva-nandini',
    name: 'B.Siva Nandini',
    role: 'Chapter Lead',
    track: 'Chapter Strategy & AI',
    department: 'MVGR On Campus',
    year: '2026–27',
    bio: 'Leads overall chapter vision, campus partnerships, speaker mentorship, and developer community initiatives at MVGR.',
    linkedinUrl: 'https://linkedin.com',
    active: true,
    order: 1,
    isStarterPreview: true,
  },
  {
    id: 'org-i-avinash',
    name: 'I Avinash',
    role: 'Technical Lead 1',
    track: 'Cloud & Web Engineering',
    department: 'MVGR On Campus',
    year: '2026–27',
    bio: 'Directs technical curriculum, Cloud & Firebase study jams, and hands-on architecture workshops across campus tracks.',
    linkedinUrl: 'https://linkedin.com',
    active: true,
    order: 2,
    isStarterPreview: true,
  },
  {
    id: 'org-pontapalli-rohith',
    name: 'Pontapalli Rohith',
    role: 'Technical Lead 2',
    track: 'Android & Systems',
    department: 'MVGR On Campus',
    year: '2026–27',
    bio: 'Facilitates mobile & systems engineering labs, hackathon project mentoring, and peer code review clinics.',
    linkedinUrl: 'https://linkedin.com',
    active: true,
    order: 3,
    isStarterPreview: true,
  },
  {
    id: 'org-k-guru-mahesh',
    name: 'K.Guru Mahesh',
    role: 'Operations & Events Lead',
    track: 'Events & Logistics',
    department: 'MVGR On Campus',
    year: '2026–27',
    bio: 'Coordinates campus seminar hall scheduling, event check-ins, lab readiness, and workshop operations.',
    linkedinUrl: 'https://linkedin.com',
    active: true,
    order: 4,
    isStarterPreview: true,
  },
  {
    id: 'org-abhiram-r',
    name: 'Abhiram R',
    role: 'Marketing & PR Lead',
    track: 'Campus Outreach',
    department: 'MVGR On Campus',
    year: '2026–27',
    bio: 'Manages chapter announcements, inter-department outreach, and external developer community communications.',
    linkedinUrl: 'https://linkedin.com',
    active: true,
    order: 5,
    isStarterPreview: true,
  },
  {
    id: 'org-ronanki-manoj',
    name: 'Ronanki Manoj',
    role: 'Design & Media Lead',
    track: 'Brand & Visual Design',
    department: 'MVGR On Campus',
    year: '2026–27',
    bio: 'Shapes event visual identity, session photography, presentation templates, and campus showcase media.',
    linkedinUrl: 'https://linkedin.com',
    active: true,
    order: 6,
    isStarterPreview: true,
  },
  {
    id: 'org-srinidhi-sadhanala',
    name: 'Srinidhi Sadhanala',
    role: 'Community & Diversity Lead',
    track: 'Community Programs',
    department: 'MVGR On Campus',
    year: '2026–27',
    bio: 'Champions inclusive student onboarding, first-year study circles, and Women Techmakers campus engagement.',
    linkedinUrl: 'https://linkedin.com',
    active: true,
    order: 7,
    isStarterPreview: true,
  },
  {
    id: 'org-g-jaswanth',
    name: 'G.Jaswanth',
    role: 'Treasurer 1',
    track: 'Finance & Sponsorships',
    department: 'MVGR On Campus',
    year: '2026–27',
    bio: 'Oversees chapter budget planning, hackathon logistics allocations, and transparent event resource tracking.',
    linkedinUrl: 'https://linkedin.com',
    active: true,
    order: 8,
    isStarterPreview: true,
  },
  {
    id: 'org-k-yukthi-sri-varma',
    name: 'K.Yukthi Sri Varma',
    role: 'Treasurer 2',
    track: 'Finance & Documentation',
    department: 'MVGR On Campus',
    year: '2026–27',
    bio: 'Coordinates event reimbursements, vendor documentation, and annual chapter activity reporting.',
    linkedinUrl: 'https://linkedin.com',
    active: true,
    order: 9,
    isStarterPreview: true,
  },
];

export const LEARNING_TRACKS = [
  {
    index: '01',
    name: 'Cloud & DevOps',
    lead: 'I Avinash',
    focus: 'Containers, Cloud Run, Kubernetes Engine, Terraform fundamentals, and production observability.',
    cadence: 'Bi-weekly Saturday labs · CS Seminar Hall',
  },
  {
    index: '02',
    name: 'AI & ML',
    lead: 'B.Siva Nandini',
    focus: 'Applied Gemini API engineering, retrieval pipelines, structured evaluations, and campus AI prototypes.',
    cadence: 'Weekly study circles · AI & DS Lab',
  },
  {
    index: '03',
    name: 'Android & Kotlin',
    lead: 'Pontapalli Rohith',
    focus: 'Jetpack Compose, Kotlin Coroutines, Material 3 adaptive design, and Play Store release workflows.',
    cadence: 'Monthly build camps · IT Lab 2',
  },
  {
    index: '04',
    name: 'Web & Firebase',
    lead: 'I Avinash & Pontapalli Rohith',
    focus: 'Modern TypeScript, React architecture, Firestore data modeling, and zero-trust security rules.',
    cadence: 'Bi-weekly code clinics · Central Library Hub',
  },
];

export interface SocialLinkItem {
  id: 'linkedin' | 'instagram';
  label: string;
  href: string;
}

export const GDG_SOCIAL_LINKS: SocialLinkItem[] = [
  {
    id: 'linkedin',
    label: 'LinkedIn',
    href: 'https://www.linkedin.com/groups/9501012/',
  },
  {
    id: 'instagram',
    label: 'Instagram',
    href: 'https://www.instagram.com/gdgoncampus_mvgr/',
  },
];

