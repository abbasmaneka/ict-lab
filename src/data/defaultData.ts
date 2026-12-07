import type { Checkpoint, PortalState, Student } from '../types.ts';

const SEED_TIMESTAMP = '2026-12-07T07:30:00.000Z';

const ICT_LAB_STUDENT_NAMES: string[] = [
  'Abdul Qadeer',
  'Abdullah Farooq Butt',
  'Abdullah Khalid',
  'Adil Nazir',
  'Aemal Nasir',
  'Alisha Fatima',
  'Aliya Imran',
  'Anas Ikram',
  'Ayesha Suhail',
  'Fazal Ur Rehman',
  'Fehmida Hussain',
  'Hafsa Saif',
  'Hashim Ali Imran',
  'Hassan Rauf',
  'Ibrar Ahmed',
  'Khalid',
  'Maham Zafar',
  'Maliha Farman',
  'Manal Khan',
  'Memona Shafaqat',
  'Mirwise Khan',
  'Mubarrah Shehzadi',
  'Muhammad Ahmad Ali',
  'Muhammad Faheem Haider',
  'Muhammad Gunj Haris',
  'Muhammad Ibrahim Khan',
  'Muhammad Moosa',
  'Muhammad Mustaqeem Bhatti',
  'Muhammad Noman Wattoo',
  'Muhammad Sadiq',
  'Muhammad Usman',
  'Muhammad Waqas',
  'Muzamil Ahmed',
  'Nafeh Umer',
  'Rabia Waheed',
  'Sadam Hussain',
  'Shafay Abdul Rehman',
  'Syed Ashar Masood',
];

export function createDefaultStudents(section = 'ICT-Lab (C)'): Student[] {
  return ICT_LAB_STUDENT_NAMES.map((name, index) => ({
    id: `stu-${String(index + 1).padStart(2, '0')}`,
    name,
    section,
    enrolled: true,
    addedAt: SEED_TIMESTAMP,
  }));
}

export function createDefaultCheckpoints(): Checkpoint[] {
  return [
    {
      id: 'chk-1',
      title: 'Group Formation & Website Idea',
      description:
        'Form a group of three enrolled classmates and submit your HTML & CSS website idea only (concept and planned pages — no code or website files yet) for instructor approval.',
      dueDate: '2026-12-12',
      maxMarks: 10,
      order: 1,
      createdAt: SEED_TIMESTAMP,
    },
    {
      id: 'chk-2',
      title: 'Wireframe & Semantic HTML Structure',
      description:
        'Design page wireframes, multi-page navigation map, and write clean semantic HTML5 markup for all core website pages.',
      dueDate: '2026-12-20',
      maxMarks: 15,
      order: 2,
      createdAt: SEED_TIMESTAMP,
    },
    {
      id: 'chk-3',
      title: 'CSS Styling, Layout & Responsiveness',
      description:
        'Style all pages using CSS Flexbox, Grid, typography, consistent color palettes, and responsive media queries for desktop and mobile.',
      dueDate: '2027-01-05',
      maxMarks: 35,
      order: 3,
      createdAt: SEED_TIMESTAMP,
    },
    {
      id: 'chk-4',
      title: 'Final Website Demo & Viva',
      description:
        'Live HTML/CSS website demonstration, responsive layout walkthrough, and final evaluation by the lab instructors.',
      dueDate: '2027-01-18',
      maxMarks: 40,
      order: 4,
      createdAt: SEED_TIMESTAMP,
    },
  ];
}

export function createDefaultPortalState(): PortalState {
  const courseTitle = 'ICT-Lab (C)';
  return {
    courseTitle,
    semesterLabel: 'Current Semester',
    teachers: ['Muhammad Waleed Ahmad', 'Sania Khalid'],
    students: createDefaultStudents(courseTitle),
    pairs: [],
    checkpoints: createDefaultCheckpoints(),
    hasInstructorPin: false,
  };
}
