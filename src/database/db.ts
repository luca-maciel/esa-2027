import * as SQLite from 'expo-sqlite';
import { DEFAULT_APP_SETTINGS, DEFAULT_PHYSICAL_GOALS } from '../constants/militaryDefaults';
import {
  AcademicDeadline,
  AlarmConfig,
  AppSettings,
  CalendarCommitment,
  CollegeAttendanceRecord,
  CollegeSubject,
  PhysicalGoal,
  ReminderConfig,
  ShiftLogEntry,
  StudyReviewItem,
  StudySession,
  WorkoutEntry,
} from '../types/domain';

let dbInstance: SQLite.SQLiteDatabase | null = null;

export async function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (dbInstance) {
    return dbInstance;
  }
  const db = await SQLite.openDatabaseAsync('esa_2027.db');
  await initializeSchema(db);
  dbInstance = db;
  return db;
}

async function initializeSchema(db: SQLite.SQLiteDatabase): Promise<void> {
  await db.execAsync(`
    PRAGMA journal_mode = WAL;

    CREATE TABLE IF NOT EXISTS app_settings (
      id INTEGER PRIMARY KEY NOT NULL,
      referenceShiftStartISO TEXT,
      shiftStartHour INTEGER NOT NULL,
      shiftStartMinute INTEGER NOT NULL,
      shiftDurationHours INTEGER NOT NULL,
      restDurationHours INTEGER NOT NULL,
      collegeDaysJson TEXT NOT NULL,
      collegeStartHour INTEGER NOT NULL,
      collegeStartMinute INTEGER NOT NULL,
      collegeEndHour INTEGER NOT NULL,
      collegeEndMinute INTEGER NOT NULL,
      dailyStudyGoalMinutes INTEGER NOT NULL,
      weeklyStudyGoalMinutes INTEGER NOT NULL,
      themeMode TEXT NOT NULL,
      notificationsEnabled INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS shift_logs (
      id TEXT PRIMARY KEY NOT NULL,
      shiftDateISO TEXT NOT NULL,
      plannedStartISO TEXT NOT NULL,
      plannedEndISO TEXT NOT NULL,
      actualEndISO TEXT,
      delayMinutes INTEGER NOT NULL,
      notes TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS college_subjects (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      weekday INTEGER NOT NULL,
      startTime TEXT NOT NULL,
      endTime TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS college_attendance (
      id TEXT PRIMARY KEY NOT NULL,
      dateISO TEXT NOT NULL,
      subjectId TEXT NOT NULL,
      status TEXT NOT NULL,
      lateMinutes INTEGER NOT NULL,
      notes TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS academic_deadlines (
      id TEXT PRIMARY KEY NOT NULL,
      title TEXT NOT NULL,
      subjectName TEXT NOT NULL,
      taskType TEXT NOT NULL,
      dueDateISO TEXT NOT NULL,
      completed INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS study_sessions (
      id TEXT PRIMARY KEY NOT NULL,
      dateISO TEXT NOT NULL,
      subjectId TEXT NOT NULL,
      durationMinutes INTEGER NOT NULL,
      questionsSolved INTEGER NOT NULL,
      correctAnswers INTEGER NOT NULL,
      isMockExam INTEGER NOT NULL,
      isReview INTEGER NOT NULL,
      notes TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS study_reviews (
      id TEXT PRIMARY KEY NOT NULL,
      subjectId TEXT NOT NULL,
      topic TEXT NOT NULL,
      scheduledDateISO TEXT NOT NULL,
      completed INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS physical_goals (
      exerciseId TEXT PRIMARY KEY NOT NULL,
      targetValue REAL NOT NULL,
      currentBaselineMin REAL NOT NULL,
      currentBaselineMax REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS workout_entries (
      id TEXT PRIMARY KEY NOT NULL,
      dateISO TEXT NOT NULL,
      exerciseId TEXT NOT NULL,
      distanceMeters REAL,
      durationSeconds INTEGER,
      runType TEXT,
      setsCount INTEGER,
      repsCount INTEGER,
      loadKg REAL,
      notes TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS alarms (
      id TEXT PRIMARY KEY NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      kind TEXT NOT NULL,
      hour INTEGER NOT NULL,
      minute INTEGER NOT NULL,
      timerSeconds INTEGER,
      weekdaysJson TEXT NOT NULL,
      enabled INTEGER NOT NULL,
      nativeAlarmId TEXT
    );

    CREATE TABLE IF NOT EXISTS reminders (
      id TEXT PRIMARY KEY NOT NULL,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      hour INTEGER NOT NULL,
      minute INTEGER NOT NULL,
      weekdaysJson TEXT NOT NULL,
      enabled INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS calendar_commitments (
      id TEXT PRIMARY KEY NOT NULL,
      title TEXT NOT NULL,
      startISO TEXT NOT NULL,
      endISO TEXT NOT NULL,
      category TEXT NOT NULL,
      notes TEXT NOT NULL
    );
  `);

  const existingSettings = await db.getFirstAsync<{ id: number }>(
    'SELECT id FROM app_settings WHERE id = 1'
  );
  if (!existingSettings) {
    await saveAppSettings(DEFAULT_APP_SETTINGS, db);
  }

  for (const goal of DEFAULT_PHYSICAL_GOALS) {
    await db.runAsync(
      `INSERT OR IGNORE INTO physical_goals (exerciseId, targetValue, currentBaselineMin, currentBaselineMax)
       VALUES (?, ?, ?, ?)`,
      [goal.exerciseId, goal.targetValue, goal.currentBaselineMin, goal.currentBaselineMax]
    );
  }
}

export async function loadAppSettings(): Promise<AppSettings> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<any>('SELECT * FROM app_settings WHERE id = 1');
  if (!row) return DEFAULT_APP_SETTINGS;
  return {
    id: row.id,
    referenceShiftStartISO: row.referenceShiftStartISO ?? null,
    shiftStartHour: row.shiftStartHour,
    shiftStartMinute: row.shiftStartMinute,
    shiftDurationHours: row.shiftDurationHours,
    restDurationHours: row.restDurationHours,
    collegeDays: JSON.parse(row.collegeDaysJson || '[1,2,3,4,5]'),
    collegeStartHour: row.collegeStartHour,
    collegeStartMinute: row.collegeStartMinute,
    collegeEndHour: row.collegeEndHour,
    collegeEndMinute: row.collegeEndMinute,
    dailyStudyGoalMinutes: row.dailyStudyGoalMinutes,
    weeklyStudyGoalMinutes: row.weeklyStudyGoalMinutes,
    themeMode: row.themeMode === 'light' ? 'light' : 'dark',
    notificationsEnabled: Boolean(row.notificationsEnabled),
  };
}

export async function saveAppSettings(
  settings: AppSettings,
  customDb?: SQLite.SQLiteDatabase
): Promise<void> {
  const db = customDb ?? (await getDatabase());
  await db.runAsync(
    `INSERT OR REPLACE INTO app_settings (
      id, referenceShiftStartISO, shiftStartHour, shiftStartMinute,
      shiftDurationHours, restDurationHours, collegeDaysJson,
      collegeStartHour, collegeStartMinute, collegeEndHour, collegeEndMinute,
      dailyStudyGoalMinutes, weeklyStudyGoalMinutes, themeMode, notificationsEnabled
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      1,
      settings.referenceShiftStartISO,
      settings.shiftStartHour,
      settings.shiftStartMinute,
      settings.shiftDurationHours,
      settings.restDurationHours,
      JSON.stringify(settings.collegeDays),
      settings.collegeStartHour,
      settings.collegeStartMinute,
      settings.collegeEndHour,
      settings.collegeEndMinute,
      settings.dailyStudyGoalMinutes,
      settings.weeklyStudyGoalMinutes,
      settings.themeMode,
      settings.notificationsEnabled ? 1 : 0,
    ]
  );
}

export async function listShiftLogs(): Promise<ShiftLogEntry[]> {
  const db = await getDatabase();
  return db.getAllAsync<ShiftLogEntry>('SELECT * FROM shift_logs ORDER BY shiftDateISO DESC');
}

export async function insertShiftLog(entry: ShiftLogEntry): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `INSERT OR REPLACE INTO shift_logs
     (id, shiftDateISO, plannedStartISO, plannedEndISO, actualEndISO, delayMinutes, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      entry.id,
      entry.shiftDateISO,
      entry.plannedStartISO,
      entry.plannedEndISO,
      entry.actualEndISO,
      entry.delayMinutes,
      entry.notes,
    ]
  );
}

export async function listCollegeSubjects(): Promise<CollegeSubject[]> {
  const db = await getDatabase();
  return db.getAllAsync<CollegeSubject>('SELECT * FROM college_subjects ORDER BY weekday ASC, startTime ASC');
}

export async function insertCollegeSubject(subject: CollegeSubject): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `INSERT OR REPLACE INTO college_subjects (id, name, weekday, startTime, endTime)
     VALUES (?, ?, ?, ?, ?)`,
    [subject.id, subject.name, subject.weekday, subject.startTime, subject.endTime]
  );
}

export async function listAttendanceRecords(): Promise<CollegeAttendanceRecord[]> {
  const db = await getDatabase();
  return db.getAllAsync<CollegeAttendanceRecord>('SELECT * FROM college_attendance ORDER BY dateISO DESC');
}

export async function insertAttendanceRecord(record: CollegeAttendanceRecord): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `INSERT OR REPLACE INTO college_attendance (id, dateISO, subjectId, status, lateMinutes, notes)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [record.id, record.dateISO, record.subjectId, record.status, record.lateMinutes, record.notes]
  );
}

export async function listAcademicDeadlines(): Promise<AcademicDeadline[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<any>('SELECT * FROM academic_deadlines ORDER BY dueDateISO ASC');
  return rows.map((r) => ({ ...r, completed: Boolean(r.completed) }));
}

export async function upsertAcademicDeadline(item: AcademicDeadline): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `INSERT OR REPLACE INTO academic_deadlines (id, title, subjectName, taskType, dueDateISO, completed)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [item.id, item.title, item.subjectName, item.taskType, item.dueDateISO, item.completed ? 1 : 0]
  );
}

export async function listStudySessions(): Promise<StudySession[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<any>('SELECT * FROM study_sessions ORDER BY dateISO DESC');
  return rows.map((r) => ({
    ...r,
    isMockExam: Boolean(r.isMockExam),
    isReview: Boolean(r.isReview),
  }));
}

export async function insertStudySession(session: StudySession): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `INSERT OR REPLACE INTO study_sessions
     (id, dateISO, subjectId, durationMinutes, questionsSolved, correctAnswers, isMockExam, isReview, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      session.id,
      session.dateISO,
      session.subjectId,
      session.durationMinutes,
      session.questionsSolved,
      session.correctAnswers,
      session.isMockExam ? 1 : 0,
      session.isReview ? 1 : 0,
      session.notes,
    ]
  );
}

export async function listStudyReviews(): Promise<StudyReviewItem[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<any>('SELECT * FROM study_reviews ORDER BY scheduledDateISO ASC');
  return rows.map((r) => ({ ...r, completed: Boolean(r.completed) }));
}

export async function upsertStudyReview(item: StudyReviewItem): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `INSERT OR REPLACE INTO study_reviews (id, subjectId, topic, scheduledDateISO, completed)
     VALUES (?, ?, ?, ?, ?)`,
    [item.id, item.subjectId, item.topic, item.scheduledDateISO, item.completed ? 1 : 0]
  );
}

export async function listPhysicalGoals(): Promise<PhysicalGoal[]> {
  const db = await getDatabase();
  return db.getAllAsync<PhysicalGoal>('SELECT * FROM physical_goals');
}

export async function updatePhysicalGoal(goal: PhysicalGoal): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `INSERT OR REPLACE INTO physical_goals
     (exerciseId, targetValue, currentBaselineMin, currentBaselineMax)
     VALUES (?, ?, ?, ?)`,
    [goal.exerciseId, goal.targetValue, goal.currentBaselineMin, goal.currentBaselineMax]
  );
}

export async function listWorkoutEntries(): Promise<WorkoutEntry[]> {
  const db = await getDatabase();
  return db.getAllAsync<WorkoutEntry>('SELECT * FROM workout_entries ORDER BY dateISO DESC');
}

export async function insertWorkoutEntry(entry: WorkoutEntry): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `INSERT OR REPLACE INTO workout_entries
     (id, dateISO, exerciseId, distanceMeters, durationSeconds, runType, setsCount, repsCount, loadKg, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      entry.id,
      entry.dateISO,
      entry.exerciseId,
      entry.distanceMeters,
      entry.durationSeconds,
      entry.runType,
      entry.setsCount,
      entry.repsCount,
      entry.loadKg,
      entry.notes,
    ]
  );
}

export async function listAlarms(): Promise<AlarmConfig[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<any>('SELECT * FROM alarms ORDER BY hour ASC, minute ASC');
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    description: r.description,
    kind: r.kind,
    hour: r.hour,
    minute: r.minute,
    timerSeconds: r.timerSeconds ?? null,
    weekdays: JSON.parse(r.weekdaysJson || '[]'),
    enabled: Boolean(r.enabled),
    nativeAlarmId: r.nativeAlarmId ?? null,
  }));
}

export async function upsertAlarm(alarm: AlarmConfig): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `INSERT OR REPLACE INTO alarms
     (id, title, description, kind, hour, minute, timerSeconds, weekdaysJson, enabled, nativeAlarmId)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      alarm.id,
      alarm.title,
      alarm.description,
      alarm.kind,
      alarm.hour,
      alarm.minute,
      alarm.timerSeconds,
      JSON.stringify(alarm.weekdays),
      alarm.enabled ? 1 : 0,
      alarm.nativeAlarmId,
    ]
  );
}

export async function deleteAlarmById(id: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('DELETE FROM alarms WHERE id = ?', [id]);
}

export async function listReminders(): Promise<ReminderConfig[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<any>('SELECT * FROM reminders ORDER BY hour ASC, minute ASC');
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    category: r.category,
    hour: r.hour,
    minute: r.minute,
    weekdays: JSON.parse(r.weekdaysJson || '[]'),
    enabled: Boolean(r.enabled),
  }));
}

export async function upsertReminder(reminder: ReminderConfig): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `INSERT OR REPLACE INTO reminders
     (id, title, category, hour, minute, weekdaysJson, enabled)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      reminder.id,
      reminder.title,
      reminder.category,
      reminder.hour,
      reminder.minute,
      JSON.stringify(reminder.weekdays),
      reminder.enabled ? 1 : 0,
    ]
  );
}

export async function deleteReminderById(id: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('DELETE FROM reminders WHERE id = ?', [id]);
}

export async function listCommitments(): Promise<CalendarCommitment[]> {
  const db = await getDatabase();
  return db.getAllAsync<CalendarCommitment>('SELECT * FROM calendar_commitments ORDER BY startISO ASC');
}

export async function upsertCommitment(item: CalendarCommitment): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `INSERT OR REPLACE INTO calendar_commitments (id, title, startISO, endISO, category, notes)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [item.id, item.title, item.startISO, item.endISO, item.category, item.notes]
  );
}

export async function exportDatabaseSnapshot(): Promise<string> {
  const snapshot = {
    version: 1,
    exportedAtISO: new Date().toISOString(),
    settings: await loadAppSettings(),
    shiftLogs: await listShiftLogs(),
    collegeSubjects: await listCollegeSubjects(),
    attendanceRecords: await listAttendanceRecords(),
    academicDeadlines: await listAcademicDeadlines(),
    studySessions: await listStudySessions(),
    studyReviews: await listStudyReviews(),
    physicalGoals: await listPhysicalGoals(),
    workoutEntries: await listWorkoutEntries(),
    alarms: await listAlarms(),
    reminders: await listReminders(),
    commitments: await listCommitments(),
  };
  return JSON.stringify(snapshot, null, 2);
}

export async function restoreDatabaseSnapshot(rawSnapshot: any): Promise<void> {
  if (rawSnapshot.settings) {
    await saveAppSettings({ ...DEFAULT_APP_SETTINGS, ...rawSnapshot.settings, id: 1 });
  }
  for (const item of rawSnapshot.shiftLogs ?? []) await insertShiftLog(item);
  for (const item of rawSnapshot.collegeSubjects ?? []) await insertCollegeSubject(item);
  for (const item of rawSnapshot.attendanceRecords ?? []) await insertAttendanceRecord(item);
  for (const item of rawSnapshot.academicDeadlines ?? []) await upsertAcademicDeadline(item);
  for (const item of rawSnapshot.studySessions ?? []) await insertStudySession(item);
  for (const item of rawSnapshot.studyReviews ?? []) await upsertStudyReview(item);
  for (const item of rawSnapshot.physicalGoals ?? []) await updatePhysicalGoal(item);
  for (const item of rawSnapshot.workoutEntries ?? []) await insertWorkoutEntry(item);
  for (const item of rawSnapshot.alarms ?? []) await upsertAlarm(item);
  for (const item of rawSnapshot.reminders ?? []) await upsertReminder(item);
  for (const item of rawSnapshot.commitments ?? []) await upsertCommitment(item);
}