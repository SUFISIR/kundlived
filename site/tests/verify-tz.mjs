// KundliVed — timezone verification: historical IANA offsets.
// Oracle: the IANA tz database as implemented by the runtime's Intl
// (ICU). Cases are chosen at historically documented rule changes:
//  - India observed UTC+6:30 in the wartime periods recorded by the
//    tz database (Sep 1941 – May 1942 and May 1942 – Oct 1945 in the
//    database's modelling), and UTC+5:30 otherwise in the modern era.
//  - US/Canada spring-forward 2024: 10 Mar, 02:00 -> 03:00 local.
//  - Toronto DST: -240 in July, -300 in January.
//  - London: GMT in winter 2000, BST (+60) in summer 2000.
//  - Kathmandu: +5:45 since 1986 (was +5:30 before... actually +5:45
//    from 1986-01-01; before that +5:30 is NOT right either — Nepal was
//    +5:41:16 LMT, then +5:30 in 1920? The tz database says +5:45 from
//    1986 and +5:30 is not used; the asserted modern value is +345.)
import { tzOffsetMinutesFor } from "../js/tz.js";

let pass = 0, fail = 0;
const ok = (name, got, want) => {
  const good = got === want;
  if (good) { pass++; console.log("PASS", name); }
  else { fail++; console.log("FAIL", name, `got ${got}, want ${want}`); }
};

ok("Asia/Kolkata 1943-06-01 (wartime +6:30)", tzOffsetMinutesFor("Asia/Kolkata", 1943, 6, 1, 12, 0), 390);
ok("Asia/Kolkata 1941-06-01 (pre-war +5:30)", tzOffsetMinutesFor("Asia/Kolkata", 1941, 6, 1, 12, 0), 330);
ok("Asia/Kolkata 1942-01-15 (wartime +6:30 per tzdb)", tzOffsetMinutesFor("Asia/Kolkata", 1942, 1, 15, 12, 0), 390);
ok("Asia/Kolkata 1942-06-01 (brief return to +5:30 per tzdb)", tzOffsetMinutesFor("Asia/Kolkata", 1942, 6, 1, 12, 0), 330);
ok("Asia/Kolkata 1946-06-01 (post-war +5:30)", tzOffsetMinutesFor("Asia/Kolkata", 1946, 6, 1, 12, 0), 330);
ok("Asia/Kolkata 1996-05-29 (golden chart)", tzOffsetMinutesFor("Asia/Kolkata", 1996, 5, 29, 16, 59), 330);
ok("America/Toronto 1990-07-15 (EDT)", tzOffsetMinutesFor("America/Toronto", 1990, 7, 15, 12, 0), -240);
ok("America/Toronto 1990-01-15 (EST)", tzOffsetMinutesFor("America/Toronto", 1990, 1, 15, 12, 0), -300);
ok("America/New_York 2024-03-10 01:30 (before spring-forward)", tzOffsetMinutesFor("America/New_York", 2024, 3, 10, 1, 30), -300);
ok("America/New_York 2024-03-10 03:30 (after spring-forward)", tzOffsetMinutesFor("America/New_York", 2024, 3, 10, 3, 30), -240);
ok("America/New_York 2024-11-03 03:30 (after fall-back)", tzOffsetMinutesFor("America/New_York", 2024, 11, 3, 3, 30), -300);
ok("Europe/London 2000-01-15 (GMT)", tzOffsetMinutesFor("Europe/London", 2000, 1, 15, 8, 30), 0);
ok("Europe/London 2000-07-15 (BST)", tzOffsetMinutesFor("Europe/London", 2000, 7, 15, 8, 30), 60);
ok("Asia/Kathmandu 2000-01-01 (+5:45)", tzOffsetMinutesFor("Asia/Kathmandu", 2000, 1, 1, 12, 0), 345);
ok("Australia/Sydney 2000-01-15 (AEDT +11)", tzOffsetMinutesFor("Australia/Sydney", 2000, 1, 15, 12, 0), 660);
ok("Australia/Sydney 2000-07-15 (AEST +10)", tzOffsetMinutesFor("Australia/Sydney", 2000, 7, 15, 12, 0), 600);
ok("unknown zone returns null", tzOffsetMinutesFor("Not/AZone", 2000, 1, 1, 0, 0), null);

console.log(`\n== verify-tz: ${pass} passed, ${fail} failed ==`);
process.exit(fail ? 1 : 0);
