"use strict";

const courses = [
  {
    id: "web-design",
    title: "Web Design Foundations",
    subtitle: "Design clean, accessible interfaces from first sketch to final screen.",
    category: "Design",
    level: "Beginner",
    duration: "37 min",
    lessonsCount: 3,
    priceInr: 799,
    color: "lilac",
    icon: "✦",
    lessons: [
      { id: "web-design-01", title: "Welcome and the design process", duration: "08:12", videoId: "M7lc1UVf-VE" },
      { id: "web-design-02", title: "Color, type, and visual hierarchy", duration: "12:45", videoId: "ScMzIvxBSi4" },
      { id: "web-design-03", title: "Building a responsive page", duration: "16:30", videoId: "ysz5S6PUM-U" }
    ]
  },
  {
    id: "javascript",
    title: "JavaScript: The Practical Start",
    subtitle: "Learn the language of the web by building useful, interactive features.",
    category: "Development",
    level: "Beginner",
    duration: "42 min",
    lessonsCount: 3,
    priceInr: 999,
    color: "sunset",
    icon: "{ }",
    lessons: [
      { id: "javascript-01", title: "How JavaScript runs in the browser", duration: "10:18", videoId: "M7lc1UVf-VE" },
      { id: "javascript-02", title: "Variables, values, and functions", duration: "14:02", videoId: "ScMzIvxBSi4" },
      { id: "javascript-03", title: "Events and interactive interfaces", duration: "18:21", videoId: "ysz5S6PUM-U" }
    ]
  },
  {
    id: "data-basics",
    title: "Data Skills for Everyone",
    subtitle: "Make confident decisions with spreadsheets, charts, and clear questions.",
    category: "Data",
    level: "All levels",
    duration: "38 min",
    lessonsCount: 3,
    priceInr: 699,
    color: "mint",
    icon: "▥",
    lessons: [
      { id: "data-basics-01", title: "A practical introduction to data", duration: "09:04", videoId: "M7lc1UVf-VE" },
      { id: "data-basics-02", title: "Clean data, better answers", duration: "13:45", videoId: "ScMzIvxBSi4" },
      { id: "data-basics-03", title: "Presenting insights with charts", duration: "15:27", videoId: "ysz5S6PUM-U" }
    ]
  },
  {
    id: "digital-marketing",
    title: "Digital Marketing Essentials",
    subtitle: "Build a practical plan for content, search, and measuring what works.",
    category: "Business",
    level: "Beginner",
    duration: "43 min",
    lessonsCount: 3,
    priceInr: 899,
    discountPercent: 30,
    color: "peach",
    icon: "↗",
    lessons: [
      { id: "digital-marketing-01", title: "Set a clear marketing goal", duration: "11:20", videoId: "M7lc1UVf-VE" },
      { id: "digital-marketing-02", title: "Know your audience", duration: "14:10", videoId: "ScMzIvxBSi4" },
      { id: "digital-marketing-03", title: "Measure and improve campaigns", duration: "17:36", videoId: "ysz5S6PUM-U" }
    ]
  },
  {
    id: "python",
    title: "Python for Curious Minds",
    subtitle: "Start coding with approachable examples and a project you can share.",
    category: "Development",
    level: "Beginner",
    duration: "45 min",
    lessonsCount: 3,
    priceInr: 1099,
    color: "blue",
    icon: "Py",
    lessons: [
      { id: "python-01", title: "Your first Python program", duration: "09:54", videoId: "M7lc1UVf-VE" },
      { id: "python-02", title: "Working with collections", duration: "16:08", videoId: "ScMzIvxBSi4" },
      { id: "python-03", title: "Build a small project", duration: "19:40", videoId: "ysz5S6PUM-U" }
    ]
  },
  {
    id: "career-communication",
    title: "Confident Communication at Work",
    subtitle: "Share ideas clearly, handle feedback, and make meetings more useful.",
    category: "Career",
    level: "All levels",
    duration: "37 min",
    lessonsCount: 3,
    priceInr: 599,
    discountPercent: 30,
    color: "rose",
    icon: "✳",
    lessons: [
      { id: "career-communication-01", title: "Start with a clear message", duration: "08:44", videoId: "M7lc1UVf-VE" },
      { id: "career-communication-02", title: "Listen and respond with intent", duration: "12:19", videoId: "ScMzIvxBSi4" },
      { id: "career-communication-03", title: "Present ideas with confidence", duration: "15:53", videoId: "ysz5S6PUM-U" }
    ]
  },
  {
    id: "upsc-foundation",
    title: "UPSC Civil Services Foundation",
    subtitle: "Build a steady foundation in polity, history, geography, and current affairs.",
    category: "Government Exams",
    level: "Foundation",
    duration: "52 min",
    lessonsCount: 3,
    priceInr: 1499,
    color: "blue",
    icon: "UP",
    lessons: [
      { id: "upsc-foundation-01", title: "How the UPSC exam is structured", duration: "12:10", videoId: "M7lc1UVf-VE" },
      { id: "upsc-foundation-02", title: "Build a practical study plan", duration: "18:20", videoId: "ScMzIvxBSi4" },
      { id: "upsc-foundation-03", title: "Current affairs: a weekly routine", duration: "21:30", videoId: "ysz5S6PUM-U" }
    ]
  },
  {
    id: "ssc-cgl",
    title: "SSC CGL Quant & Reasoning",
    subtitle: "Strengthen core quantitative aptitude and reasoning with a repeatable practice plan.",
    category: "Government Exams",
    level: "All levels",
    duration: "48 min",
    lessonsCount: 3,
    priceInr: 899,
    color: "sunset",
    icon: "SSC",
    lessons: [
      { id: "ssc-cgl-01", title: "Plan your SSC CGL preparation", duration: "10:12", videoId: "M7lc1UVf-VE" },
      { id: "ssc-cgl-02", title: "Quant: improve accuracy first", duration: "17:14", videoId: "ScMzIvxBSi4" },
      { id: "ssc-cgl-03", title: "Reasoning: timed practice routine", duration: "20:34", videoId: "ysz5S6PUM-U" }
    ]
  },
  {
    id: "banking-prelims",
    title: "Banking PO Prelims Starter",
    subtitle: "Get oriented to banking aptitude, reasoning, and a focused mock-test routine.",
    category: "Government Exams",
    level: "Beginner",
    duration: "46 min",
    lessonsCount: 3,
    priceInr: 899,
    color: "lilac",
    icon: "₹",
    lessons: [
      { id: "banking-prelims-01", title: "Banking exam sections and strategy", duration: "11:05", videoId: "M7lc1UVf-VE" },
      { id: "banking-prelims-02", title: "Reasoning: start with fundamentals", duration: "15:50", videoId: "ScMzIvxBSi4" },
      { id: "banking-prelims-03", title: "Build a useful mock-test review", duration: "19:05", videoId: "ysz5S6PUM-U" }
    ]
  },
  {
    id: "railway-rrb",
    title: "Railway RRB NTPC Essentials",
    subtitle: "Organize general awareness, mathematics, and reasoning revision into clear steps.",
    category: "Government Exams",
    level: "Beginner",
    duration: "44 min",
    lessonsCount: 3,
    priceInr: 799,
    color: "mint",
    icon: "RRB",
    lessons: [
      { id: "railway-rrb-01", title: "Understand the RRB NTPC pattern", duration: "09:45", videoId: "M7lc1UVf-VE" },
      { id: "railway-rrb-02", title: "Revise general awareness efficiently", duration: "15:10", videoId: "ScMzIvxBSi4" },
      { id: "railway-rrb-03", title: "Practice and review your weak areas", duration: "19:05", videoId: "ysz5S6PUM-U" }
    ]
  },
  {
    id: "ctet-foundation",
    title: "CTET & TET Teaching Foundations",
    subtitle: "Explore child development, pedagogy, and a simple plan for consistent revision.",
    category: "Government Exams",
    level: "Foundation",
    duration: "50 min",
    lessonsCount: 3,
    priceInr: 999,
    color: "peach",
    icon: "TET",
    lessons: [
      { id: "ctet-foundation-01", title: "Map the CTET and TET papers", duration: "11:30", videoId: "M7lc1UVf-VE" },
      { id: "ctet-foundation-02", title: "Child development and pedagogy basics", duration: "18:20", videoId: "ScMzIvxBSi4" },
      { id: "ctet-foundation-03", title: "Create a weekly revision cycle", duration: "20:10", videoId: "ysz5S6PUM-U" }
    ]
  },
  {
    id: "state-psc",
    title: "State PSC General Studies",
    subtitle: "Plan general studies preparation around the state-specific syllabus and reliable revision.",
    category: "Government Exams",
    level: "Foundation",
    duration: "49 min",
    lessonsCount: 3,
    priceInr: 1199,
    color: "rose",
    icon: "PSC",
    lessons: [
      { id: "state-psc-01", title: "Read a state PSC syllabus strategically", duration: "10:20", videoId: "M7lc1UVf-VE" },
      { id: "state-psc-02", title: "Connect state topics with general studies", duration: "18:05", videoId: "ScMzIvxBSi4" },
      { id: "state-psc-03", title: "Build an answer and revision routine", duration: "20:35", videoId: "ysz5S6PUM-U" }
    ]
  }
];

const categories = [...new Set(courses.map((course) => course.category))];
const COURSE_VALIDITY_DAYS = 365;
const demoClasses = [
  {
    id: "pcstudio-introduction",
    title: "A quick introduction to The PCStudio",
    description: "Meet the creator and get a feel for the practical, creator-led learning on The PCStudio.",
    category: "The PCStudio",
    duration: "Video preview",
    videoUrl: "/media/the-pcstudio-demo.mp4?v=6"
  },
  {
    id: "ssc-quant-demo",
    title: "SSC: Build speed without losing accuracy",
    description: "Try a focused quant lesson and see how a simple practice loop works.",
    category: "Government Exams",
    duration: "10 min",
    videoId: "ScMzIvxBSi4"
  },
  {
    id: "web-design-demo",
    title: "Skills: Your first responsive web page",
    description: "Preview a practical lesson from the web design learning track.",
    category: "Development",
    duration: "9 min",
    videoId: "ysz5S6PUM-U"
  }
];

function findCourse(courseId) {
  return courses.find((course) => course.id === courseId);
}

function getEffectivePriceInr(course) {
  return Math.round(course.priceInr * (100 - (course.discountPercent || 0)) / 100);
}

function toPublicCourse(course) {
  const { lessons, ...publicCourse } = course;
  const discountPercent = course.discountPercent || 0;
  return {
    ...publicCourse,
    mrpInr: discountPercent ? course.priceInr : null,
    priceInr: getEffectivePriceInr(course),
    discountPercent,
    validityDays: COURSE_VALIDITY_DAYS
  };
}

module.exports = {
  courses,
  categories,
  demoClasses,
  COURSE_VALIDITY_DAYS,
  findCourse,
  getEffectivePriceInr,
  toPublicCourse
};
