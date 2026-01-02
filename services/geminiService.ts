import { GoogleGenAI, Type } from "@google/genai";
import { Faculty, Subject, Room, TimetableEntry, GeneratorConfig, TeachingAssignment } from "../types";

// Always use this specific initialization as per Google GenAI SDK guidelines
//const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
const ai = new GoogleGenAI({ apiKey: import.meta.env.VITE_API_KEY });
//const ai = new GoogleGenAI({ apiKey: import.meta.env.VITE_API_KEY });


const jsonStringify = (obj: any) => JSON.stringify(obj, null, 2);

export const generateTimetable = async (
  faculty: Faculty[],
  subjects: Subject[],
  rooms: Room[],
  config: GeneratorConfig,
  assignments: TeachingAssignment[],
  existingGlobalSchedules: any[] 
): Promise<TimetableEntry[]> => {
  const prompt = `You are a professional Academic Scheduler for L.D. College of Engineering (IT Department).
  TASK: Generate an hourly-distributed timetable for ${config.semester}.
  
  LDCE STANDARD HOURLY SLOTS:
  Slot 1: 10:30 AM - 11:30 AM
  Slot 2: 11:30 AM - 12:30 PM
  RECESS: 12:30 PM - 01:00 PM (LUNCH BREAK)
  Slot 3: 01:00 PM - 02:00 PM
  Slot 4: 02:00 PM - 03:00 PM
  RECESS: 03:00 PM - 03:15 PM (SHORT BREAK)
  Slot 5: 03:15 PM - 04:15 PM
  Slot 6: 04:15 PM - 05:15 PM

  STRICT RULES:
  1. DAYS: MUST cover Monday to Saturday. Saturday can be half-day (first 4 slots).
  2. NO HALF-HOUR LECTURES. Lectures must follow the Hourly Slots exactly.
  3. LABS: Continuous 2-hour block (e.g. 10:30-12:30).
  4. BREAKS: Always include entries for "Lunch Break" (12:30-01:00) and "Short Break" (03:00-03:15) as "Break" type.
  5. GLOBAL CONFLICTS: Do not assign these faculty to these times: ${jsonStringify(existingGlobalSchedules.map(s => ({ faculty: s.faculty, day: s.day, time: s.time })))}

  LOAD:
  ${jsonStringify(assignments)}
  
  RESOURCES:
  - Faculty: ${jsonStringify(faculty.map(f => f.name))}
  - Rooms: ${jsonStringify(rooms.map(r => r.number))}

  RETURN:
  JSON array of TimetableEntry objects mapping days and standard slots.`;

  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash",
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            day: { type: Type.STRING },
            time: { type: Type.STRING },
            subject: { type: Type.STRING },
            faculty: { type: Type.STRING },
            room: { type: Type.STRING },
            type: { type: Type.STRING },
          },
          required: ["day", "time", "subject", "faculty", "room", "type"],
        },
      },
    },
  });

  try {
    return JSON.parse(response.text || "[]");
  } catch (error) {
    console.error("Failed to parse Gemini response:", error);
    return [];
  }
};