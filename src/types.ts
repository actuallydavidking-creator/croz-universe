export type ID = string
export interface Base { id: ID; created: number; updated: number; sample?: boolean }
export interface Check { id: ID; text: string; done: boolean; taskId?: ID }

export const STATUSES = ['To Do', 'In Progress', 'In Review', 'Completed', 'On Hold'] as const
export const PRIORITIES = ['Low', 'Medium', 'High', 'Urgent'] as const
export const PROJECT_STATUSES = ['Planning', 'Active', 'In Review', 'Completed', 'On Hold'] as const
export const CATEGORIES = ['Social Media Design', 'Branding', 'Marketing Campaign', 'Digital Illustration', 'Photo Editing', 'Presentation Design', 'Video & Motion Graphics', 'Other']
export const ASSET_CATEGORIES = ['Inspiration', 'Moodboards', 'Typography', 'Color Palettes', 'Photography', 'Graphic Elements', 'Illustrations', 'Design References', 'Other']
export const IDEA_TYPES = ['Design concept', 'Creative idea', 'Campaign idea', 'Visual reference', 'Random thought', 'Future project']
export const PROJECT_COLORS = ['#e5604d', '#dd9c2b', '#5e9f5b', '#2f9c95', '#4a7fe0', '#8a68d8', '#d1609f', '#7d8590']

export interface Task extends Base { title: string; description: string; projectId: ID; priority: string; start: string; due: string; status: string; tags: string[]; checklist: Check[]; notes: string; completedAt: string }
export interface Shot { id: ID; image: string; title: string; date: string }
export interface Revision { id: ID; number: number; description: string; date: string; image: string }
/** One comment from a client, supervisor or teammate. */
export interface Feedback { id: ID; text: string; from: string; date: string; done: boolean; revision: number }
export interface Project extends Base { feedback: Feedback[]; handoff: Check[]; name: string; description: string; client: string; category: string; start: string; deadline: string; status: string; progressMode: string; progress: number; tags: string[]; deliverables: Check[]; notes: string; color: string; cover: string; archived: boolean; gallery: Shot[]; revisions: Revision[] }
export interface LinkItem { id: ID; label: string; url: string }
export interface CustomField { id: ID; label: string; value: string }
export interface BriefBody { objective: string; audience: string; direction: string; visualRefs: string; content: string; dimensions: string; palette: string[]; typography: string; deliverables: string; instructions: string; custom: CustomField[] }
export interface Brief extends Base, BriefBody { handoff: Check[]; title: string; projectId: ID; deadline: string; links: LinkItem[]; images: string[]; revisions: Revision[] }
export interface Template extends Base, BriefBody { name: string }
export interface Asset extends Base { title: string; description: string; category: string; tags: string[]; url: string; notes: string; image: string; favorite: boolean; collectionId: ID; projectId: ID; colors: string[] }
export interface Collection extends Base { name: string }
export interface Journal extends Base { date: string; did: string; learned: string; challenges: string; improve: string; tomorrow: string; notes: string; projectId: ID; taskIds: ID[] }
export interface Score { id: ID; date: string; score: number; note: string }
export interface Milestone extends Check { date?: string }
export interface Skill extends Base { name: string; category: string; target: number; notes: string; history: Score[]; milestones: Check[] }
export interface Work extends Base { title: string; images: string[]; description: string; process: string; tools: string[]; contribution: string; outcome: string; completed: string; category: string; reflection: string; tags: string[]; portfolio: boolean }
export interface Meeting extends Base { title: string; date: string; time: string; participants: string[]; agenda: string; discussion: string; feedback: string; decisions: string; actions: Check[]; projectId: ID }
export interface Idea extends Base { text: string; type: string; tags: string[]; favorite: boolean; notes: string; convertedKind: string; convertedId: ID }
export interface TimeEntry extends Base { projectId: ID; taskId: ID; date: string; minutes: number; desc: string }
export interface Timer extends Base { running: boolean; startedAt: number; projectId: ID; taskId: ID; desc: string }
/** Rounds of focused work and breaks. Finished rounds become time entries. */
export interface Focus extends Base { running: boolean; phase: string; startedAt: number; round: number; rounds: number; work: number; rest: number; projectId: ID; taskId: ID; desc: string }
export type Theme = 'dark' | 'light' | 'inkwild'
export interface Widget { id: string; on: boolean }
export interface Settings extends Base {
  onboarded: boolean; name: string; role: string; company: string; avatar: string
  theme: Theme; dateFormat: string; weekStart: number; compact: boolean; reduceMotion: boolean
  notifyOverdue: boolean; notifyToday: boolean; notifyUpcoming: boolean; notifyMeetings: boolean; notifyJournal: boolean; upcomingDays: number
  dismissed: string[]; widgets: Widget[]
  buddy: string; buddyImage: string; buddyName: string
  chatOn: boolean; driveAuto: boolean; driveAt: number; driveDay: string; /** projects stored in Drive and then removed here, whose folders must stay */ kept: string[]
  internStart: string; internEnd: string; internHours: number; supervisor: string
  companionOn: boolean; celebrate: boolean; unlocked: string[]
}

export interface Kinds {
  task: Task; project: Project; brief: Brief; template: Template; asset: Asset; collection: Collection
  journal: Journal; skill: Skill; work: Work; meeting: Meeting; idea: Idea; time: TimeEntry
  timer: Timer; focus: Focus; settings: Settings
}
export type Kind = keyof Kinds
export type Rec = Kinds[Kind]

export const WIDGETS: Record<string, string> = {
  internship: 'Internship progress', focus: 'Today’s focus', deadlines: 'Upcoming deadlines', recent: 'Recently worked on',
  activity: 'Weekly activity', completion: 'Task completion', notes: 'Recently updated notes', actions: 'Quick actions',
}

const body: BriefBody = { objective: '', audience: '', direction: '', visualRefs: '', content: '', dimensions: '', palette: [], typography: '', deliverables: '', instructions: '', custom: [] }
type D<T> = Omit<T, keyof Base>
/** Defaults double as the schema: loaded and imported records are checked against these shapes. */
export const DEFAULTS: { [K in Kind]: D<Kinds[K]> } = {
  task: { title: '', description: '', projectId: '', priority: 'Medium', start: '', due: '', status: 'To Do', tags: [], checklist: [], notes: '', completedAt: '' },
  project: { name: '', description: '', client: '', category: 'Branding', start: '', deadline: '', status: 'Active', progressMode: 'auto', progress: 0, tags: [], deliverables: [], notes: '', color: PROJECT_COLORS[4], cover: '', archived: false, gallery: [], revisions: [], feedback: [], handoff: [] },
  brief: { title: '', projectId: '', deadline: '', links: [], images: [], revisions: [], handoff: [], ...body },
  template: { name: '', ...body },
  asset: { title: '', description: '', category: 'Inspiration', tags: [], url: '', notes: '', image: '', favorite: false, collectionId: '', projectId: '', colors: [] },
  collection: { name: '' },
  journal: { date: '', did: '', learned: '', challenges: '', improve: '', tomorrow: '', notes: '', projectId: '', taskIds: [] },
  skill: { name: '', category: 'Design skills', target: 8, notes: '', history: [], milestones: [] },
  work: { title: '', images: [], description: '', process: '', tools: [], contribution: '', outcome: '', completed: '', category: 'Branding', reflection: '', tags: [], portfolio: false },
  meeting: { title: '', date: '', time: '', participants: [], agenda: '', discussion: '', feedback: '', decisions: '', actions: [], projectId: '' },
  idea: { text: '', type: 'Random thought', tags: [], favorite: false, notes: '', convertedKind: '', convertedId: '' },
  time: { projectId: '', taskId: '', date: '', minutes: 0, desc: '' },
  timer: { running: false, startedAt: 0, projectId: '', taskId: '', desc: '' },
  focus: { running: false, phase: 'work', startedAt: 0, round: 1, rounds: 4, work: 25, rest: 5, projectId: '', taskId: '', desc: '' },
  settings: {
    onboarded: false, name: '', role: '', company: '', avatar: '', theme: 'dark', dateFormat: 'D MMM YYYY', weekStart: 1, compact: false, reduceMotion: false,
    notifyOverdue: true, notifyToday: true, notifyUpcoming: true, notifyMeetings: true, notifyJournal: true, upcomingDays: 3,
    dismissed: [], widgets: Object.keys(WIDGETS).map(id => ({ id, on: true })), buddy: 'mascot', buddyImage: '', buddyName: '', chatOn: true, driveAuto: false, driveAt: 0, driveDay: '', kept: [], internStart: '', internEnd: '', internHours: 0, supervisor: '', companionOn: true, celebrate: true, unlocked: ['blot'],
  },
}
