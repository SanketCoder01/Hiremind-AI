/**
 * Skill taxonomy used for normalisation, free-text skill detection and related-technology
 * reasoning. Aliases flagged `listOnly` are too ambiguous to detect in prose
 * (e.g. "Go", "Express", "Excel") and only match exact entries in structured lists.
 */
export type SkillCategory =
  | 'Programming Languages'
  | 'Frameworks'
  | 'Databases'
  | 'Cloud Technologies'
  | 'AI/ML Skills'
  | 'Tools'
  | 'Technical Skills'
  | 'Soft Skills';

export interface SkillDef {
  name: string;
  category: SkillCategory;
  aliases: string[];
  listOnly?: string[];
  related?: string[];
}

/**
 * Implication rules: demonstrating the key skill also demonstrates the listed skills
 * (e.g. TypeScript ⇒ JavaScript, PostgreSQL ⇒ SQL). Used one level deep, at reduced strength.
 */
export const IMPLIES: Record<string, string[]> = {
  TypeScript: ['JavaScript'],
  React: ['JavaScript'],
  'Next.js': ['React', 'JavaScript'],
  'React Native': ['React', 'JavaScript'],
  'Vue.js': ['JavaScript'],
  Angular: ['TypeScript', 'JavaScript'],
  'Node.js': ['JavaScript'],
  'Express.js': ['Node.js', 'JavaScript'],
  'Spring Boot': ['Java'],
  Hibernate: ['Java'],
  Android: ['Java'],
  Django: ['Python'],
  Flask: ['Python'],
  FastAPI: ['Python'],
  Pandas: ['Python'],
  'Scikit-learn': ['Python', 'Machine Learning'],
  TensorFlow: ['Python', 'Deep Learning'],
  PyTorch: ['Python', 'Deep Learning'],
  'Deep Learning': ['Machine Learning'],
  MySQL: ['SQL'],
  PostgreSQL: ['SQL'],
  'Oracle DB': ['SQL'],
  Kubernetes: ['Docker'],
  Flutter: ['Dart'],
};

export function impliedBy(skill: string): string[] {
  return Object.entries(IMPLIES).filter(([, v]) => v.includes(skill)).map(([k]) => k);
}

export const SKILLS: SkillDef[] = [
  // Languages
  { name: 'JavaScript', category: 'Programming Languages', aliases: ['javascript', 'es6', 'ecmascript'], listOnly: ['js'], related: ['TypeScript'] },
  { name: 'TypeScript', category: 'Programming Languages', aliases: ['typescript'], listOnly: ['ts'], related: ['JavaScript'] },
  { name: 'Python', category: 'Programming Languages', aliases: ['python', 'python3'] },
  { name: 'Java', category: 'Programming Languages', aliases: ['java', 'core java', 'java 17', 'java 8'], related: ['Kotlin', 'Spring Boot'] },
  { name: 'C++', category: 'Programming Languages', aliases: ['c++', 'cpp'] },
  { name: 'C#', category: 'Programming Languages', aliases: ['c#', 'csharp'] },
  { name: 'C', category: 'Programming Languages', aliases: [], listOnly: ['c', 'c programming'] },
  { name: 'Go', category: 'Programming Languages', aliases: ['golang'], listOnly: ['go'] },
  { name: 'Kotlin', category: 'Programming Languages', aliases: ['kotlin'], related: ['Java', 'Android'] },
  { name: 'Dart', category: 'Programming Languages', aliases: ['dart'], related: ['Flutter'] },
  { name: 'PHP', category: 'Programming Languages', aliases: ['php', 'laravel'] },
  { name: 'R', category: 'Programming Languages', aliases: ['r programming', 'rstudio'], listOnly: ['r'] },
  { name: 'HTML', category: 'Technical Skills', aliases: ['html', 'html5'] },
  { name: 'CSS', category: 'Technical Skills', aliases: ['css', 'css3', 'scss', 'sass'], related: ['Tailwind CSS'] },

  // Frameworks
  { name: 'React', category: 'Frameworks', aliases: ['react', 'react.js', 'reactjs', 'react js', 'react hooks', 'redux'], related: ['Next.js', 'React Native', 'JavaScript'] },
  { name: 'Next.js', category: 'Frameworks', aliases: ['next.js', 'nextjs', 'next js'], related: ['React'] },
  { name: 'React Native', category: 'Frameworks', aliases: ['react native', 'react-native'], related: ['React'] },
  { name: 'Angular', category: 'Frameworks', aliases: ['angular', 'angularjs'], related: ['TypeScript'] },
  { name: 'Vue.js', category: 'Frameworks', aliases: ['vue', 'vue.js', 'vuejs', 'nuxt'] },
  { name: 'Tailwind CSS', category: 'Frameworks', aliases: ['tailwind', 'tailwindcss', 'tailwind css'], related: ['CSS'] },
  { name: 'Node.js', category: 'Frameworks', aliases: ['node.js', 'nodejs', 'node js'], listOnly: ['node'], related: ['Express.js', 'JavaScript'] },
  { name: 'Express.js', category: 'Frameworks', aliases: ['express.js', 'expressjs', 'express js'], listOnly: ['express'], related: ['Node.js'] },
  { name: 'Spring Boot', category: 'Frameworks', aliases: ['spring boot', 'springboot', 'spring mvc', 'spring framework'], listOnly: ['spring'], related: ['Java', 'Hibernate'] },
  { name: 'Hibernate', category: 'Frameworks', aliases: ['hibernate', 'jpa'], related: ['Spring Boot'] },
  { name: 'Django', category: 'Frameworks', aliases: ['django', 'django rest framework', 'drf'], related: ['Python', 'Flask', 'FastAPI'] },
  { name: 'Flask', category: 'Frameworks', aliases: ['flask'], related: ['Python', 'Django', 'FastAPI'] },
  { name: 'FastAPI', category: 'Frameworks', aliases: ['fastapi', 'fast api'], related: ['Python', 'Flask'] },
  { name: 'Flutter', category: 'Frameworks', aliases: ['flutter'], related: ['Dart', 'Android'] },
  { name: 'Android', category: 'Frameworks', aliases: ['android', 'android studio', 'jetpack compose'], related: ['Kotlin', 'Java'] },
  { name: '.NET', category: 'Frameworks', aliases: ['.net', 'asp.net', 'dotnet', '.net core'], related: ['C#'] },

  // Databases
  { name: 'SQL', category: 'Databases', aliases: ['sql', 'sql queries', 'pl/sql', 't-sql'], related: ['MySQL', 'PostgreSQL'] },
  { name: 'MySQL', category: 'Databases', aliases: ['mysql'], related: ['SQL', 'PostgreSQL'] },
  { name: 'PostgreSQL', category: 'Databases', aliases: ['postgresql', 'postgres'], related: ['SQL', 'MySQL'] },
  { name: 'MongoDB', category: 'Databases', aliases: ['mongodb', 'mongo db', 'mongoose'], listOnly: ['mongo'] },
  { name: 'Redis', category: 'Databases', aliases: ['redis'] },
  { name: 'Firebase', category: 'Databases', aliases: ['firebase', 'firestore'] },
  { name: 'Oracle DB', category: 'Databases', aliases: ['oracle database', 'oracle db'], listOnly: ['oracle'], related: ['SQL'] },

  // Cloud & DevOps
  { name: 'AWS', category: 'Cloud Technologies', aliases: ['aws', 'amazon web services', 'ec2', 'aws ec2', 's3', 'aws s3', 'aws lambda', 'lambda functions', 'elastic beanstalk', 'cloudfront', 'aws rds', 'dynamodb', 'sagemaker'], related: ['Azure', 'GCP'] },
  { name: 'Azure', category: 'Cloud Technologies', aliases: ['azure', 'microsoft azure'], related: ['AWS', 'GCP'] },
  { name: 'GCP', category: 'Cloud Technologies', aliases: ['gcp', 'google cloud', 'google cloud platform', 'bigquery', 'cloud run'], related: ['AWS', 'Azure'] },
  { name: 'Docker', category: 'Cloud Technologies', aliases: ['docker', 'dockerfile', 'docker compose', 'docker-compose', 'dockerized', 'dockerised'], related: ['Kubernetes'] },
  { name: 'Kubernetes', category: 'Cloud Technologies', aliases: ['kubernetes', 'k8s', 'kubectl', 'helm'], related: ['Docker'] },
  { name: 'CI/CD', category: 'Tools', aliases: ['ci/cd', 'cicd', 'github actions', 'jenkins', 'gitlab ci', 'continuous integration'] },
  { name: 'Linux', category: 'Tools', aliases: ['linux', 'ubuntu', 'bash scripting', 'shell scripting'] },
  { name: 'Git', category: 'Tools', aliases: ['git', 'github', 'gitlab', 'version control'] },
  { name: 'REST APIs', category: 'Technical Skills', aliases: ['rest api', 'rest apis', 'restful', 'restful api', 'restful apis', 'rest endpoints'], related: ['GraphQL'] },
  { name: 'GraphQL', category: 'Technical Skills', aliases: ['graphql', 'apollo'] },
  { name: 'Microservices', category: 'Technical Skills', aliases: ['microservices', 'microservice'] },
  { name: 'Data Structures & Algorithms', category: 'Technical Skills', aliases: ['data structures', 'algorithms', 'dsa'] },
  { name: 'System Design', category: 'Technical Skills', aliases: ['system design', 'low level design', 'high level design'] },
  { name: 'Unit Testing', category: 'Tools', aliases: ['unit testing', 'jest', 'junit', 'pytest', 'mocha', 'test cases'] },
  { name: 'Figma', category: 'Tools', aliases: ['figma'] },
  { name: 'Postman', category: 'Tools', aliases: ['postman'] },

  // AI / ML / Data
  { name: 'Machine Learning', category: 'AI/ML Skills', aliases: ['machine learning', 'ml models', 'ml model', 'supervised learning', 'classification model', 'regression model', 'random forest', 'xgboost'], listOnly: ['ml'], related: ['Deep Learning', 'Scikit-learn', 'Python'] },
  { name: 'Deep Learning', category: 'AI/ML Skills', aliases: ['deep learning', 'neural network', 'neural networks', 'cnn', 'lstm', 'transformers'], related: ['Machine Learning', 'TensorFlow', 'PyTorch'] },
  { name: 'TensorFlow', category: 'AI/ML Skills', aliases: ['tensorflow', 'keras'], related: ['Deep Learning', 'PyTorch'] },
  { name: 'PyTorch', category: 'AI/ML Skills', aliases: ['pytorch', 'torch'], related: ['Deep Learning', 'TensorFlow'] },
  { name: 'Scikit-learn', category: 'AI/ML Skills', aliases: ['scikit-learn', 'sklearn', 'scikit learn'], related: ['Machine Learning'] },
  { name: 'NLP', category: 'AI/ML Skills', aliases: ['nlp', 'natural language processing', 'text classification', 'sentiment analysis', 'spacy', 'nltk'], related: ['Machine Learning', 'Generative AI'] },
  { name: 'Computer Vision', category: 'AI/ML Skills', aliases: ['computer vision', 'opencv', 'image classification', 'object detection', 'yolo'], related: ['Deep Learning'] },
  { name: 'Generative AI', category: 'AI/ML Skills', aliases: ['generative ai', 'genai', 'llm', 'llms', 'large language model', 'langchain', 'prompt engineering', 'rag', 'openai api'], related: ['NLP'] },
  { name: 'Pandas', category: 'AI/ML Skills', aliases: ['pandas'], related: ['Data Analysis', 'NumPy'] },
  { name: 'NumPy', category: 'AI/ML Skills', aliases: ['numpy'], related: ['Pandas'] },
  { name: 'Data Analysis', category: 'AI/ML Skills', aliases: ['data analysis', 'data analytics', 'exploratory data analysis', 'eda', 'data cleaning', 'data visualization', 'data visualisation', 'matplotlib', 'seaborn'], related: ['Pandas', 'SQL', 'Power BI'] },
  { name: 'Power BI', category: 'Tools', aliases: ['power bi', 'powerbi', 'dax'], related: ['Data Analysis', 'Tableau'] },
  { name: 'Tableau', category: 'Tools', aliases: ['tableau'], related: ['Data Analysis', 'Power BI'] },
  { name: 'Excel', category: 'Tools', aliases: ['ms excel', 'microsoft excel', 'advanced excel', 'pivot tables', 'vlookup'], listOnly: ['excel'], related: ['Data Analysis'] },
  { name: 'Statistics', category: 'AI/ML Skills', aliases: ['statistics', 'statistical analysis', 'hypothesis testing', 'probability'] },

  // Soft skills
  { name: 'Communication', category: 'Soft Skills', aliases: ['communication', 'communication skills', 'presentation skills'] },
  { name: 'Teamwork', category: 'Soft Skills', aliases: ['teamwork', 'team player', 'collaboration'] },
  { name: 'Problem Solving', category: 'Soft Skills', aliases: ['problem solving', 'problem-solving', 'analytical thinking'] },
  { name: 'Leadership', category: 'Soft Skills', aliases: ['leadership', 'team lead', 'led a team'] },
  { name: 'Agile', category: 'Soft Skills', aliases: ['agile', 'scrum', 'jira', 'sprint planning'] },
];

const byName = new Map(SKILLS.map((s) => [s.name.toLowerCase(), s]));
const aliasIndex = new Map<string, SkillDef>();
for (const s of SKILLS) {
  aliasIndex.set(s.name.toLowerCase(), s);
  for (const a of [...s.aliases, ...(s.listOnly || [])]) aliasIndex.set(a.toLowerCase(), s);
}

/** Normalise a skill string from a structured list (exact/alias match). */
export function canonicalSkill(raw: string): string {
  const k = raw.trim().toLowerCase().replace(/\s+/g, ' ');
  const hit = aliasIndex.get(k) || aliasIndex.get(k.replace(/\.js$/, '')) || aliasIndex.get(k + '.js');
  return hit ? hit.name : raw.trim();
}

export function skillDef(name: string): SkillDef | undefined {
  return byName.get(name.toLowerCase()) || aliasIndex.get(name.toLowerCase());
}

export function relatedSkills(name: string): string[] {
  const d = skillDef(name);
  const out = new Set(d?.related || []);
  for (const s of SKILLS) if (s.related?.includes(d?.name || name)) out.add(s.name);
  out.delete(d?.name || name);
  return [...out];
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const textPatterns: { skill: SkillDef; re: RegExp; alias: string }[] = [];
for (const s of SKILLS) {
  const aliases = new Set([...s.aliases]);
  if (!s.listOnly?.includes(s.name.toLowerCase()) && s.name.length > 2) aliases.add(s.name.toLowerCase());
  for (const a of aliases) {
    textPatterns.push({ skill: s, alias: a, re: new RegExp(`(?<![a-z0-9+#])${esc(a)}(?![a-z0-9+#])`, 'i') });
  }
}

export interface TextSkillHit {
  skill: string;
  alias: string;
  index: number;
}

/** Detect taxonomy skills mentioned in free text (word-boundary aware, ambiguity-safe). */
export function detectSkillsInText(text: string): TextSkillHit[] {
  if (!text) return [];
  const found = new Map<string, TextSkillHit>();
  for (const p of textPatterns) {
    const m = p.re.exec(text);
    if (m && !found.has(p.skill.name)) found.set(p.skill.name, { skill: p.skill.name, alias: p.alias, index: m.index });
  }
  return [...found.values()].sort((a, b) => a.index - b.index);
}

/** Does the text mention this canonical skill? Returns the matching snippet. */
export function findSkillMention(text: string, skill: string): { snippet: string; alias: string } | null {
  if (!text) return null;
  const def = skillDef(skill);
  const aliases = def ? [...def.aliases, ...(def.name.length > 2 && !def.listOnly?.includes(def.name.toLowerCase()) ? [def.name.toLowerCase()] : [])] : [skill.toLowerCase()];
  for (const a of aliases) {
    const re = new RegExp(`(?<![a-z0-9+#])${esc(a)}(?![a-z0-9+#])`, 'i');
    const m = re.exec(text);
    if (m) return { snippet: sentenceAround(text, m.index), alias: a };
  }
  return null;
}

/** Match a structured list entry (technologies array / skills list) to a canonical skill. */
export function listContains(list: string[], skill: string): string | null {
  const target = skillDef(skill)?.name || skill;
  for (const item of list) if (canonicalSkill(item).toLowerCase() === target.toLowerCase()) return item;
  return null;
}

export function sentenceAround(text: string, index: number, max = 220): string {
  // Sentence boundaries: ". " / "! " / "? " followed by whitespace, or a newline (so "Node.js" is not split).
  const boundary = /[.!?](?=\s)|\n/g;
  let start = 0;
  let end = text.length;
  let m: RegExpExecArray | null;
  while ((m = boundary.exec(text))) {
    if (m.index < index) start = m.index + 1;
    else {
      end = m.index + 1;
      break;
    }
  }
  let s = text.slice(start, end).trim();
  if (s.length > max) {
    const off = Math.max(0, index - start - max / 2);
    s = (off > 0 ? '…' : '') + s.slice(off, off + max).trim() + '…';
  }
  return s;
}

export const SKILL_CATEGORIES: SkillCategory[] = [
  'Technical Skills',
  'Programming Languages',
  'Frameworks',
  'Databases',
  'Cloud Technologies',
  'AI/ML Skills',
  'Tools',
  'Soft Skills',
];

// ---------- Geography ----------
export const STATE_REGION: Record<string, string> = {
  Maharashtra: 'West', Gujarat: 'West', Goa: 'West', Rajasthan: 'North',
  Karnataka: 'South', 'Tamil Nadu': 'South', Telangana: 'South', Kerala: 'South', 'Andhra Pradesh': 'South',
  Delhi: 'North', 'Uttar Pradesh': 'North', Haryana: 'North', Punjab: 'North', 'Himachal Pradesh': 'North', Uttarakhand: 'North', 'Jammu and Kashmir': 'North', Chandigarh: 'North',
  'Madhya Pradesh': 'Central', Chhattisgarh: 'Central',
  'West Bengal': 'East', Odisha: 'East', Bihar: 'East', Jharkhand: 'East',
  Assam: 'North-East', Meghalaya: 'North-East', Manipur: 'North-East', Tripura: 'North-East', Nagaland: 'North-East', Mizoram: 'North-East', 'Arunachal Pradesh': 'North-East', Sikkim: 'North-East',
};
export const INDIAN_STATES = Object.keys(STATE_REGION).sort();

export const CITY_STATE: Record<string, string> = {
  Mumbai: 'Maharashtra', Pune: 'Maharashtra', Nagpur: 'Maharashtra', Nashik: 'Maharashtra', Aurangabad: 'Maharashtra', 'Navi Mumbai': 'Maharashtra', Thane: 'Maharashtra', Kolhapur: 'Maharashtra',
  Ahmedabad: 'Gujarat', Surat: 'Gujarat', Vadodara: 'Gujarat', Rajkot: 'Gujarat', Gandhinagar: 'Gujarat',
  Bengaluru: 'Karnataka', Bangalore: 'Karnataka', Mysuru: 'Karnataka', Mangaluru: 'Karnataka', Hubballi: 'Karnataka',
  Chennai: 'Tamil Nadu', Coimbatore: 'Tamil Nadu', Madurai: 'Tamil Nadu', Tiruchirappalli: 'Tamil Nadu',
  Hyderabad: 'Telangana', Warangal: 'Telangana',
  'New Delhi': 'Delhi', Delhi: 'Delhi',
  Noida: 'Uttar Pradesh', Lucknow: 'Uttar Pradesh', Kanpur: 'Uttar Pradesh', Ghaziabad: 'Uttar Pradesh', Varanasi: 'Uttar Pradesh', Prayagraj: 'Uttar Pradesh',
  Gurugram: 'Haryana', Gurgaon: 'Haryana', Faridabad: 'Haryana',
  Kochi: 'Kerala', Thiruvananthapuram: 'Kerala',
  Kolkata: 'West Bengal', Bhubaneswar: 'Odisha', Patna: 'Bihar', Ranchi: 'Jharkhand',
  Indore: 'Madhya Pradesh', Bhopal: 'Madhya Pradesh', Raipur: 'Chhattisgarh',
  Jaipur: 'Rajasthan', Udaipur: 'Rajasthan', Chandigarh: 'Chandigarh', Mohali: 'Punjab', Ludhiana: 'Punjab',
  Visakhapatnam: 'Andhra Pradesh', Vijayawada: 'Andhra Pradesh', Guwahati: 'Assam', Panaji: 'Goa', Dehradun: 'Uttarakhand',
};

export function regionOf(state?: string | null): string {
  return (state && STATE_REGION[state]) || 'Other';
}

// ---------- Education ----------
export const EDU_LEVELS = { any: 0, diploma: 1, bachelor: 2, master: 3, phd: 4 } as const;
export type EduLevel = keyof typeof EDU_LEVELS;

export function degreeLevel(degree: string): EduLevel {
  const d = ` ${degree.toLowerCase()} `;
  if (/\bph\.?\s?d\b|doctor(ate)?\b/.test(d)) return 'phd';
  if (/\b(m\.?\s?tech|m\.?\s?e|m\.?\s?sc|mca|mba|m\.?\s?s|m\.?\s?com|pgdm|master'?s?|post\s?graduate|postgraduate)\b/.test(d)) return 'master';
  if (/\b(b\.?\s?tech|b\.?\s?e|b\.?\s?sc|bca|bba|b\.?\s?com|bachelor'?s?|b\.?\s?s|undergraduate|graduate|degree)\b/.test(d)) return 'bachelor';
  if (/\b(diploma|polytechnic)\b/.test(d)) return 'diploma';
  return 'any';
}

export const FIELD_KEYWORDS: Record<string, string[]> = {
  'Computer Science': ['computer science', 'computer engineering', 'cse', 'computer', 'software'],
  'Information Technology': ['information technology', 'it', 'information science'],
  'Electronics': ['electronics', 'ece', 'entc', 'electronics and telecommunication', 'electrical'],
  'Data Science': ['data science', 'artificial intelligence', 'ai', 'machine learning', 'aiml', 'ai & ds', 'ai&ds', 'statistics', 'mathematics'],
  'Computer Applications': ['computer applications', 'bca', 'mca'],
};

export function fieldMatches(text: string, fields: string[]): string | null {
  const t = ` ${text.toLowerCase()} `;
  for (const f of fields) {
    const kws = FIELD_KEYWORDS[f] || [f.toLowerCase()];
    for (const k of kws) if (new RegExp(`(?<![a-z])${esc(k)}(?![a-z])`).test(t)) return f;
  }
  return null;
}
