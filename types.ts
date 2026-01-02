
export type ResourceType = 'faculty' | 'subject' | 'room' | 'ai-generator' | 'saved-schedules';

export interface Faculty {
  id: string;
  name: string;
  designation: string;
  subject: string;
}

export interface Subject {
  id: string;
  code: string;
  name: string;
  type: 'Theory' | 'Practical';
  semester: number;
}

export interface Room {
  id: string;
  number: string;
  capacity: number;
  type: 'Classroom' | 'Lab';
}

export interface TeachingAssignment {
  id: string;
  facultyName: string;
  subjectName: string;
  weeklyHours: number;
  isLab: boolean;
  isContinuous: boolean;
}

export interface TimeConfig {
  startTime: string; // e.g., "10:30 AM"
  endTime: string;   // e.g., "05:15 PM"
  lunchStart: string;
  lunchEnd: string;
  refreshStart: string;
  refreshEnd: string;
}

export interface GeneratorConfig {
  department: string;
  semester: string;
  division: string;
  facultyFilter: string;
  prioritizeLabs: boolean;
  timeConfig: TimeConfig;
}

export interface TimetableEntry {
  day: string;
  time: string;
  subject: string;
  faculty: string;
  room: string;
  type: 'Theory' | 'Practical' | 'Break';
}

export const DAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
