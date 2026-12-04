import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseResume } from '../src/ai/resumeParser.js';
import { parseGithubUrl } from '../src/lib/github.js';

const RESUME = `ANIKET PATIL
Nashik, Maharashtra | github.com/aniketp | linkedin.com/in/aniket-patil

EDUCATION
B.E. in Computer Engineering
K.K. Wagh Institute of Engineering, Nashik 2021 - 2025 | CGPA 8.1

SKILLS
Languages: Python, Java
Frameworks: React, Spring Boot

PROJECTS
Smart Parking | Python, OpenCV
• Detects free parking slots from CCTV video and shows them on a web page

EXPERIENCE
Data Analyst Intern at TCS | Jan 2024 - Mar 2024
• Built dashboards in Power BI using SQL

CERTIFICATIONS
Python for Everybody - Coursera (2023)
`;

test('resume auto-fill: finds skills, education, project, internship, certification and links', () => {
  const r = parseResume(RESUME);
  for (const s of ['Python', 'Java', 'React', 'Spring Boot', 'SQL']) assert.ok(r.skills.includes(s), `skill ${s}`);
  assert.equal(r.education[0].graduationYear, 2025);
  assert.equal(r.education[0].startYear, 2021);
  assert.match(r.education[0].institution, /Wagh Institute/);
  assert.equal(r.projects[0].title, 'Smart Parking');
  assert.ok(r.projects[0].description.length >= 20);
  assert.equal(r.internships[0].organization, 'TCS');
  assert.equal(r.internships[0].role, 'Data Analyst Intern');
  assert.equal(r.internships[0].startDate, '2024-01');
  assert.equal(r.internships[0].endDate, '2024-03');
  assert.equal(r.certifications[0].issuer, 'Coursera');
  assert.equal(r.links.githubUrl, 'https://github.com/aniketp');
  assert.equal(r.links.linkedinUrl, 'https://linkedin.com/in/aniket-patil');
});

test('resume auto-fill: skill names like Node.js are not treated as websites', () => {
  const r = parseResume('PROJECTS\nChat App | Node.js, Socket.io\n• Real-time chat application for college students with rooms');
  assert.equal(r.projects[0].liveUrl, undefined);
  assert.equal(r.links.portfolioUrl, undefined);
});

test('GitHub evidence check: parses repository and profile links, rejects others', () => {
  assert.deepEqual(parseGithubUrl('https://github.com/priya/shop-easy'), { owner: 'priya', repo: 'shop-easy' });
  assert.deepEqual(parseGithubUrl('https://github.com/priya/shop-easy.git'), { owner: 'priya', repo: 'shop-easy' });
  assert.deepEqual(parseGithubUrl('https://github.com/priya'), { owner: 'priya', repo: undefined });
  assert.equal(parseGithubUrl('https://gitlab.com/priya/app'), null);
  assert.equal(parseGithubUrl('not a url'), null);
});

import { assertPublicUrl } from '../src/lib/github.js';
import { assertFileContent } from '../src/lib/files.js';

test('security: link checker refuses local, private and non-web addresses (SSRF)', async () => {
  for (const u of ['http://localhost:4000', 'http://127.0.0.1/admin', 'http://169.254.169.254/latest/meta-data', 'http://10.0.0.5', 'http://192.168.1.1', 'http://[::1]/', 'ftp://example.com', 'http://user:pw@example.com', 'http://example.com:22'])
    await assert.rejects(assertPublicUrl(u), /blocked/, u);
  await assert.doesNotReject(assertPublicUrl('https://93.184.215.14/'));
});

test('security: uploads must really be the file type their name says', () => {
  assert.doesNotThrow(() => assertFileContent('cv.pdf', Buffer.from('%PDF-1.7 ...')));
  assert.doesNotThrow(() => assertFileContent('cv.docx', Buffer.from([0x50, 0x4b, 0x03, 0x04, 1, 2])));
  assert.doesNotThrow(() => assertFileContent('me.png', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d])));
  assert.throws(() => assertFileContent('cv.pdf', Buffer.from('<script>alert(1)</script>')), /does not look like/);
  assert.throws(() => assertFileContent('me.png', Buffer.from('<html></html>')), /does not look like/);
});

test('GitHub evidence check: rejects names with unexpected characters', () => {
  assert.equal(parseGithubUrl('https://github.com/a%2F..%2Fb/repo'), null);
  assert.equal(parseGithubUrl('https://github.com/user/repo%00name'), null);
});

test('resume auto-fill: projects and internships are copied word for word from PDF-style text', () => {
  const r = parseResume(`ACADEMIC PROJECTS
HireMind AI – Evidence-Based Recruitment Platform (Jan 2025 – May 2025)
•
Built a recruitment portal where recruiters upload a JD and get the top 20 candidates
with proof from projects and internships.
•
Implemented rule-based skill extraction in Node.js.
Tech Stack: React, TypeScript, Node.js, Supabase
https://github.com/rohand/hiremind

Smart Irrigation System
An IoT based system that waters plants automatically using soil moisture sensors and
an Arduino.

INTERNSHIP EXPERIENCE
Software Development Intern
Persistent Systems, Pune | June 2024 - August 2024
- Developed REST APIs using Spring Boot and MySQL for the HR portal, reducing manual
work by 30%.

Data Analyst Intern | Tata Consultancy Services
- Cleaned and analysed sales data using Python.
`);
  assert.equal(r.projects.length, 2);
  const p = r.projects[0];
  assert.equal(p.title, 'HireMind AI – Evidence-Based Recruitment Platform');
  assert.equal(p.description, '• Built a recruitment portal where recruiters upload a JD and get the top 20 candidates with proof from projects and internships.\n• Implemented rule-based skill extraction in Node.js.');
  assert.deepEqual([p.startDate, p.endDate], ['2025-01', '2025-05']);
  assert.ok(p.technologies.includes('Supabase') && p.technologies.includes('React'));
  assert.equal(p.githubUrl, 'https://github.com/rohand/hiremind');
  assert.equal(r.projects[1].title, 'Smart Irrigation System');
  assert.equal(r.projects[1].description, 'An IoT based system that waters plants automatically using soil moisture sensors and an Arduino.');
  const [a, b] = r.internships;
  assert.equal(a.role, 'Software Development Intern');
  assert.equal(a.organization, 'Persistent Systems');
  assert.deepEqual([a.startDate, a.endDate], ['2024-06', '2024-08']);
  assert.equal(a.responsibilities, '• Developed REST APIs using Spring Boot and MySQL for the HR portal, reducing manual work by 30%.');
  assert.equal(b.organization, 'Tata Consultancy Services');
  assert.deepEqual(b.missing, ['startDate']); // kept, and flagged for the candidate to fill in
});
