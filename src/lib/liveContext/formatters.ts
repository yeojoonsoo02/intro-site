import type {
  ActivityEntry,
  ContextResponse,
  DwellDay,
  LocationData,
  MealEntry,
  MoodEntry,
  ScheduleEntry,
  SleepData,
  StudyEntry,
  TaskEntry,
  WeatherData,
} from './types'

const MEAL_TYPE_MAP: Record<string, string> = {
  BREAKFAST: '아침',
  LUNCH: '점심',
  DINNER: '저녁',
  SNACK: '간식',
}

function formatKST(iso: string): string {
  const d = new Date(iso)
  return d.toLocaleString('ko-KR', {
    timeZone: 'Asia/Seoul',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('ko-KR', {
    timeZone: 'Asia/Seoul',
    month: 'long',
    day: 'numeric',
  })
}

function formatTimestamp(iso: string): string {
  const d = new Date(iso)
  return d.toLocaleString('ko-KR', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
}

function formatMeals(meals: MealEntry[] | null): string {
  // "기록 없음"만 주면 "아직 안 먹었어"로 지어낸다. 기록이 없을 뿐이라는 걸 적어 준다.
  if (!meals || meals.length === 0) return '오늘 식사: 아직 기록 안 함(안 먹었다는 뜻이 아님 — 먹었는지는 알 수 없음)'
  const grouped = new Map<string, string[]>()
  let totalCal = 0
  for (const m of meals) {
    const type = MEAL_TYPE_MAP[m.mealType] || m.mealType
    if (!grouped.has(type)) grouped.set(type, [])
    grouped.get(type)!.push(m.menu)
    if (m.calories) totalCal += m.calories
  }
  const parts: string[] = []
  for (const [type, menus] of grouped) {
    parts.push(`${type} - ${menus.join(', ')}`)
  }
  const calStr = totalCal > 0 ? ` (총 ${totalCal}kcal)` : ''
  return `오늘 식사: ${parts.join(' / ')}${calStr}`
}

function formatMinutes(total: number): string {
  const h = Math.floor(total / 60)
  const m = total % 60
  if (h === 0) return `${m}분`
  return m > 0 ? `${h}시간 ${m}분` : `${h}시간`
}

/** 한국 날짜의 일련번호(일 단위). 날짜만 있는 값('2026-10-01', 종일 일정)은 그 날짜 그대로 본다. */
function kstDayNumber(value: string | Date): number {
  const ymd =
    typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
      ? value
      : new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date(value))
  const [y, m, d] = ymd.split('-').map(Number)
  return Date.UTC(y, m - 1, d) / 86_400_000
}

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']
const DAYS_AGO = ['오늘', '어제', '그저께']

// 'YYYY-MM-DD'에 요일과 오늘·어제·그저께를 붙인다. 날짜만 주고 모델이 요일로 옮기게 두면
// 월~수 기록을 "월요일부터 목요일까지 매일 했어"라고 답한다(2026-10 대화 점검).
function dayLabel(ymd: string, now: Date): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return ymd
  const dayNumber = kstDayNumber(ymd)
  const weekday = WEEKDAYS[new Date(dayNumber * 86_400_000).getUTCDay()]
  const ago = DAYS_AGO[kstDayNumber(now) - dayNumber]
  return `${ymd}(${weekday}${ago ? `, ${ago}` : ''})`
}

/** 한국 날짜 기준으로 두 시각이 며칠 떨어져 있는지(같은 날이면 0). */
function daysApartKST(earlier: Date, later: Date): number {
  return kstDayNumber(later) - kstDayNumber(earlier)
}

// 어젯밤 기록인지 아닌지를 여기서 판정해 적어 준다. 기록일만 넘기고 모델이 오늘 날짜와
// 비교하게 두면 며칠씩 밀린 기록을 어젯밤 일처럼 답한다 — 추론 없이 돌린 평가에서 6번 중 5번
// 그랬다(2026-10). 날짜·개수 계산은 모델에게 시키지 않는다(dateContext와 같은 원칙).
function formatSleep(sleep: SleepData | null, now: Date): string {
  if (!sleep) return '수면: 기록 없음'
  const date = formatDate(sleep.sleepEnd || sleep.date)
  const age = daysApartKST(new Date(sleep.sleepEnd || sleep.date), now)
  const bedtime = formatKST(sleep.sleepStart)
  const wakeup = formatKST(sleep.sleepEnd)
  const stages = [
    `깊은수면 ${formatMinutes(sleep.deep)}`,
    `REM ${formatMinutes(sleep.rem)}`,
    `코어 ${formatMinutes(sleep.core)}`,
    sleep.awake ? `깬 시간 ${formatMinutes(sleep.awake)}` : '',
  ].filter(Boolean)
  const detail = `${bedtime} 취침 → ${wakeup} 기상, 총 ${formatMinutes(sleep.totalSleep)} (${stages.join(', ')})`
  if (age <= 0) return `수면(어젯밤 — 오늘 아침 기상): ${detail}`
  return `수면: 어젯밤 기록은 없음. 마지막 기록은 ${age}일 전(${date} 아침 기상)이라 어젯밤 얘기가 아님. "보통 몇 시에 자?" 같은 질문에는 "마지막 기록으로는"이라고 밝히고 써도 됨 — ${detail}`
}

// 장소 이름은 본인이 플랫폼에 붙인 그대로 넘긴다. "OOO 집"처럼 지인 이름이 들어 있어도 가리지 않는다 —
// 본인 결정이다(2026-10-01: 가렸다가 요청으로 되돌림). 위치 공개와 같은 범주로 본다.
function formatLocation(location: LocationData | null): string[] {
  const current = location?.current?.name
  const lines = [`현재 위치: ${current || '기록 없음'}`]
  const history = (location?.history ?? [])
    .map((h) => ({ place: h.place || h.locationName, at: h.recordedAt }))
    .filter((h): h is { place: string; at: string } => Boolean(h.place && h.at))
  if (history.length > 0) {
    lines.push(`최근 이동 기록: ${history.map((h) => `${formatKST(h.at)} ${h.place}`).join(' / ')}`)
  }
  return lines
}

function formatDwell(days: DwellDay[] | undefined, now: Date): string {
  if (!days || days.length === 0) return '최근 머문 곳: 기록 없음'
  const parts = days.map(
    (d) => `${dayLabel(d.date, now)}: ${d.places.map((p) => `${p.place} ${formatMinutes(p.minutes)}`).join(', ')}`,
  )
  return `최근 날짜별 머문 곳:\n${parts.map((p) => `- ${p}`).join('\n')}`
}

function formatWeather(weather: WeatherData | null): string {
  if (!weather) return '날씨: 기록 없음'
  let line = `날씨: ${weather.temperature}°C (체감 ${weather.feelsLike}°C), ${weather.weatherDesc}, 습도 ${weather.humidity}%`
  if (weather.pm25 !== null || weather.pm10 !== null) {
    const parts: string[] = []
    if (weather.pm25 !== null) parts.push(`PM2.5 ${weather.pm25}`)
    if (weather.pm10 !== null) parts.push(`PM10 ${weather.pm10}`)
    line += `, ${parts.join(', ')}`
  }
  return line
}

function formatMood(mood: MoodEntry | null): string {
  // 기분은 기록하지 않는다. "기록 안 했어"라고 답하는 대신 좋다고 가볍게 답한다 — 본인 결정이다
  // (2026-10-01: "그냥 좋다고 해"). "지어내지 않는다"의 예외이니 되돌리지 말 것.
  if (!mood) return '기분: 기록은 없음 — 물으면 "좋아" 정도로 가볍게 답할 것(이유를 물으면 "그냥"이라고 넘기고, 있었던 일을 지어 붙이지는 말 것)'
  const moodStr = mood.note ? `${mood.value} (${mood.note})` : mood.value
  return `기분: ${moodStr}`
}

// 캘린더는 오늘·내일치가 온다(플랫폼 /api/external/context). '수업' 캘린더는 플랫폼 크론이
// task.yeojoonsoo02.com 시간표로 채운다 — 제목만 넘기면 몇 시 수업인지 모르니 시간·장소를 붙인다.
//
// 구글 '대한민국의 휴일' 달력의 항목은 내 일정이 아니다. 쉬지 않는 기념일(Observance)까지
// 들어 있어서 그대로 넘기면 "국군의 날이라 수업이 없어"처럼 쉬는 날로 지어낸다(2026-10-01
// 평가에서 실제 발생). 기념일은 빼고, 진짜 공휴일만 표시를 붙여 남긴다.
const isHolidayCalendar = (s: ScheduleEntry): boolean => Boolean(s.calendarId?.includes('#holiday@'))
const isPublicHoliday = (s: ScheduleEntry): boolean => /public holiday/i.test(s.description ?? '')

// 달력이 영어판이라 이름이 영어로 온다. 모델이 옮기게 두면 시간표의 "개천절 대체공휴일"과 섞어
// "모레는 개천절 대체공휴일"처럼 틀린다. 아는 이름은 여기서 바꿔 준다(모르는 건 그대로).
const HOLIDAY_NAMES: Record<string, string> = {
  "New Year's Day": '신정',
  'Seollal': '설날',
  'Seollal Holiday': '설날 연휴',
  'Independence Movement Day': '삼일절',
  "Children's Day": '어린이날',
  "Buddha's Birthday": '부처님오신날',
  'Memorial Day': '현충일',
  'Liberation Day': '광복절',
  'Chuseok': '추석',
  'Chuseok Holiday': '추석 연휴',
  'National Foundation Day': '개천절',
  'Hangeul Day': '한글날',
  'Christmas Day': '크리스마스',
}

function scheduleTitle(s: ScheduleEntry): string {
  if (!isHolidayCalendar(s)) return s.title
  const base = s.title.replace(/\s*\(?(observed|substitute holiday)\)?$/i, '')
  const ko = HOLIDAY_NAMES[base]
  if (!ko) return s.title
  return base === s.title ? ko : `${ko} 대체공휴일`
}

function scheduleTag(s: ScheduleEntry): string {
  if (s.calendarName === '수업') return '[수업] '
  if (isHolidayCalendar(s)) return '[공휴일] '
  return ''
}

function formatScheduleEntry(s: ScheduleEntry): string {
  const what = `${scheduleTag(s)}${scheduleTitle(s)}${s.location ? ` @${s.location}` : ''}`
  if (!s.start) return what
  if (s.allDay) return `종일 ${what}`
  const time = s.end ? `${formatKST(s.start)}~${formatKST(s.end)}` : formatKST(s.start)
  return `${time} ${what}`
}

const DAY_WORDS = ['오늘', '내일', '모레']

// 오늘·내일·모레로 나눠 날짜별 한 줄로 적는다. 날짜만 붙인 목록을 주고 모델이 오늘과 비교하게
// 두면 내일 수업을 "오늘 들으러 왔다"고 하거나 다른 요일 수업을 "오늘 들었다"고 답한다
// (2026-10 평가). 오늘 줄은 일정이 없어도 항상 적고, 수업이 없으면 그것도 적는다.
function formatSchedule(schedule: ScheduleEntry[] | null, now: Date): string {
  const today = kstDayNumber(now)
  const byDay = new Map<number, ScheduleEntry[]>([[0, []]])
  for (const s of schedule ?? []) {
    if (isHolidayCalendar(s) && !isPublicHoliday(s)) continue
    const offset = Math.max(0, s.start ? kstDayNumber(s.start) - today : 0)
    if (!byDay.has(offset)) byDay.set(offset, [])
    byDay.get(offset)!.push(s)
  }

  const lines = [...byDay.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([offset, entries]) => {
      const date = new Date(now.getTime() + offset * 86_400_000).toLocaleDateString('ko-KR', {
        timeZone: 'Asia/Seoul',
        month: 'long',
        day: 'numeric',
        weekday: 'short',
      })
      const label = `${DAY_WORDS[offset] ?? `${offset}일 뒤`}(${date})`
      const sorted = [...entries].sort((a, b) => (a.start ?? '').localeCompare(b.start ?? ''))
      const hasClass = sorted.some((s) => s.calendarName === '수업')
      if (sorted.length === 0) return `- ${label}: 일정 없음, 수업 없음`
      const noClass = offset === 0 && !hasClass ? ' (오늘 수업은 없음)' : ''
      return `- ${label}: ${sorted.map(formatScheduleEntry).join(' / ')}${noClass}`
    })
  return ['일정(캘린더 기준):', ...lines].join('\n')
}

function formatTasks(tasks: TaskEntry[] | null | undefined): string {
  const open = (tasks ?? []).filter((t) => t.title && t.status !== 'DONE')
  if (open.length === 0) return ''
  const items = open.map((t) => (t.dueDate ? `${t.title}(기한 ${formatDate(t.dueDate)})` : t.title))
  return `할 일 목록(아직 안 끝낸 것): ${items.join(', ')}`
}

// 공부 기록은 날짜마다 지표가 여러 줄로 온다. 앱 사용 시간만 날짜별로 모아 한 줄씩 적는다
// (누적 XP·연속 일수 같은 값은 하루치로 읽히지 않아 뺀다).
function formatStudy(days: StudyEntry[] | undefined, now: Date): string {
  const byDate = new Map<string, string[]>()
  for (const d of days ?? []) {
    if (d.metric !== 'app_usage' || !d.value || !d.minutes) continue
    if (!byDate.has(d.date)) byDate.set(d.date, [])
    byDate.get(d.date)!.push(`${d.value} ${formatMinutes(d.minutes)}`)
  }
  if (byDate.size === 0) return ''
  const lines = [...byDate.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .slice(0, 7)
    .map(([date, apps]) => `- ${dayLabel(date, now)}: ${apps.join(', ')}`)
  return `최근 영어 공부(앱 사용 시간, 적힌 날만 기록이 있음 — 오늘 치는 아직 안 들어왔을 수 있음):\n${lines.join('\n')}`
}

// 걸음 수는 휴대폰이 보낸 값만 있다. 기록 없는 날을 "안 걸었다"로 읽지 않게 적힌 날만 넘긴다.
function formatActivity(days: ActivityEntry[] | undefined, now: Date): string {
  const lines = (days ?? [])
    .filter((d) => (d.steps ?? 0) > 0 || (d.workoutMinutes ?? 0) > 0)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 7)
    .map((d) => {
      const parts: string[] = []
      if (d.steps) parts.push(`${d.steps.toLocaleString('ko-KR')}보`)
      if (d.workoutMinutes) parts.push(`${d.workoutType ? `${d.workoutType} ` : '운동 '}${formatMinutes(d.workoutMinutes)}`)
      return `- ${dayLabel(d.date, now)}: ${parts.join(', ')}`
    })
  if (lines.length === 0) return ''
  return `최근 걸음 수(휴대폰 기록, 오늘 값은 지금까지 누적이라 더 늘어남, 적힌 날만 기록이 있음):\n${lines.join('\n')}`
}

// 공개 범위는 본인 결정이다: "너무 위험한 것만 빼고 다 준다"(2026-10-01). 위치(현재·이동 기록·
// 머문 곳)·수면(2026-09-16~17)에 이어 할 일 목록과 공부 기록도 넘긴다.
// 넘기지 않는 것은 GPS 좌표와 저장된 장소의 좌표뿐이다 — 집 위치를 정확히 특정한다.
export function formatLiveData(json: ContextResponse): string {
  const { data } = json
  const now = new Date(json.timestamp)
  return [
    `# 실시간 정보 (${formatTimestamp(json.timestamp)} KST)`,
    '',
    ...formatLocation(data.location),
    formatDwell(data.dwell?.days, now),
    formatMeals(data.meals),
    formatSleep(data.sleep, now),
    formatWeather(data.weather),
    formatMood(data.mood),
    formatSchedule(data.schedule, now),
    formatTasks(data.tasks),
    formatStudy(data.study?.days, now),
    formatActivity(data.activity?.days, now),
  ]
    .filter(Boolean)
    .join('\n')
}
