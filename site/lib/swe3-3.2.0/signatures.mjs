// Signature table of the 107 API functions of Swiss Ephemeris 3 (swephexp.h).
//
// swe3wasm.mjs builds the JavaScript functions from this table; the type
// definitions (tools/gen_types.mjs) and the native C reference of the tests
// (tools/gen_cref.mjs) are generated from it as well.
//
// Per function (name = C name without swe_):
//   ret   [type] or [type, name]: the C return value; type "int" (int,
//         int32, centisec), "double", "string" (char *) or "void"; name is
//         the property of the result object ("retflag" for int, "retval"
//         for double and string if not given)
//   err   how the C function reports an error; the JavaScript function
//         returns it as in C: "ERR" return value == ERR; "neg" return value
//         < 0; "before" returned time < the start time (the crossing
//         functions); "houses" ERR, see swe3wasm.mjs; absent: no error return
//   args  [name, kind, size, alloc, default] in C order:
//         "double", "int", "bool", "char" (string of one character),
//         "gregflag" (int, SE_GREG_CAL or SE_JUL_CAL), "string" (char *;
//         null is passed as ""), "nstring" (char *; null is passed as NULL),
//         "double[]" (input array of up to size doubles, missing ones are 0)
//         outputs: "out double", "out int" (one value), "out double[]"
//         (size values returned, alloc doubles allocated if larger),
//         "out string" (alloc bytes), "inout string" (char * read and
//         returned, alloc bytes; null is passed as ""), "buf" (char buffer of alloc bytes that the
//         C function returns as its value), "serr" (char serr[AS_MAXCH])
//   desc  short description for the type definitions
// Array sizes are those of the documentation swephprg3.md (line numbers of
// SE 3.00.01 in the comments), or of the C source where it says nothing.
// A function with outputs (serr included) returns an object with the C
// return value and the outputs under their C names; one without outputs
// returns the C return value.
const STR = 512;      // input strings: at least this size, the C code may write into them (tolower)
const STNAME = 512;   // star names, in/out: swephprg3.md:2272 asks for >= 41, SE_MAX_STNAME is 256
const AS_MAXCH = 256;
const IFLAG = 2 | 256;  // SEFLG_SWIEPH | SEFLG_SPEED
const geopos3 = ["geopos", "double[]", 3];
const datm4 = ["datm", "double[]", 4];   // swephprg3.md:3823-3831
const dobs6 = ["dobs", "double[]", 6];   // swephprg3.md:3844-3855
const serr = ["serr", "serr"];
const tret10 = ["tret", "out double[]", 10];   // swephprg3.md:2751
const attr20 = ["attr", "out double[]", 20];   // swephprg3.md:2752
export const signatures = {
  // 2. ephemeris files and library
  // NULL and "" both select SE_EPHE_PATH (swi_choose_ephe_path(), sweph.c:1348)
  set_ephe_path: { ret: ["void"], args: [["path", "string", 0, 0, null]],
    desc: "Sets the directories of the ephemeris files; null: default path SE_EPHE_PATH." },
  set_jpl_file: { ret: ["void"], args: [["fname", "string"]],
    desc: "Sets the name of the JPL ephemeris file (with SEFLG_JPLEPH)." },
  close: { ret: ["void"], args: [],
    desc: "Closes the ephemeris files and resets the internal state." },
  get_library_path: { ret: ["string"], args: [["spath", "buf", 0, AS_MAXCH]],
    desc: "Path of the library (in WebAssembly: of the module)." },
  get_current_file_data: { ret: ["string"],
    args: [["ifno", "int"], ["tfstart", "out double"], ["tfend", "out double"], ["denum", "out int"]],
    desc: "File used in the last calc() or fixstar(): name (retval, null if none), start and end date, DE number." },
  version: { ret: ["string"], args: [["s", "buf", 0, AS_MAXCH]],
    desc: "Version of Swiss Ephemeris, e.g. \"3.02.00\"." },
  get_denum: { ret: ["int"], args: [],
    desc: "Number of the JPL ephemeris (DE) used." },
  // 3. planets
  calc: { ret: ["int", "retflag"], err: "ERR",
    args: [["tjd", "double"], ["ipl", "int"], ["iflag", "int", 0, 0, IFLAG], ["xx", "out double[]", 6], serr],
    desc: "Position of a body at a Julian day in ET (TT)." },
  calc_ut: { ret: ["int", "retflag"], err: "ERR",
    args: [["tjd_ut", "double"], ["ipl", "int"], ["iflag", "int", 0, 0, IFLAG], ["xx", "out double[]", 6], serr],
    desc: "Position of a body at a Julian day in UT." },
  calc_pctr: { ret: ["int", "retflag"], err: "ERR",
    args: [["tjd", "double"], ["ipl", "int"], ["iplctr", "int"], ["iflag", "int"], ["xxret", "out double[]", 6], serr],
    desc: "Position of a body as seen from another body (planetocentric), ET." },
  get_planet_name: { ret: ["string"], args: [["ipl", "int"], ["spname", "buf", 0, AS_MAXCH]],
    desc: "Name of a body." },
  // 5. crossings; error: returned time < start time (swephprg3.md:2020)
  solcross: { ret: ["double"], err: "before",
    args: [["x2cross", "double"], ["jd_et", "double"], ["flag", "int"], serr],
    desc: "Next time (ET) the Sun crosses longitude x2cross." },
  solcross_ut: { ret: ["double"], err: "before",
    args: [["x2cross", "double"], ["jd_ut", "double"], ["flag", "int"], serr],
    desc: "Next time (UT) the Sun crosses longitude x2cross." },
  mooncross: { ret: ["double"], err: "before",
    args: [["x2cross", "double"], ["jd_et", "double"], ["flag", "int"], serr],
    desc: "Next time (ET) the Moon crosses longitude x2cross." },
  mooncross_ut: { ret: ["double"], err: "before",
    args: [["x2cross", "double"], ["jd_ut", "double"], ["flag", "int"], serr],
    desc: "Next time (UT) the Moon crosses longitude x2cross." },
  mooncross_node: { ret: ["double"], err: "before",
    args: [["jd_et", "double"], ["flag", "int"], ["xlon", "out double"], ["xlat", "out double"], serr],
    desc: "Next time (ET) the Moon crosses its node; xlon, xlat: its position then." },
  mooncross_node_ut: { ret: ["double"], err: "before",
    args: [["jd_ut", "double"], ["flag", "int"], ["xlon", "out double"], ["xlat", "out double"], serr],
    desc: "Next time (UT) the Moon crosses its node; xlon, xlat: its position then." },
  // error: return value < 0 (swephprg3.md:2135)
  helio_cross: { ret: ["int", "retflag"], err: "neg",
    args: [["ipl", "int"], ["x2cross", "double"], ["jd_et", "double"], ["iflag", "int"], ["dir", "int"], ["jd_cross", "out double"], serr],
    desc: "Time (ET) a planet crosses a heliocentric longitude; dir >= 0 forward, < 0 backward." },
  helio_cross_ut: { ret: ["int", "retflag"], err: "neg",
    args: [["ipl", "int"], ["x2cross", "double"], ["jd_ut", "double"], ["iflag", "int"], ["dir", "int"], ["jd_cross", "out double"], serr],
    desc: "Time (UT) a planet crosses a heliocentric longitude; dir >= 0 forward, < 0 backward." },
  // 4. fixed stars
  fixstar: { ret: ["int", "retflag"], err: "ERR",
    args: [["star", "inout string", 0, STNAME], ["tjd", "double"], ["iflag", "int"], ["xx", "out double[]", 6], serr],
    desc: "Position of a fixed star, ET; star returns the full name \"name,nomenclature\"." },
  fixstar_ut: { ret: ["int", "retflag"], err: "ERR",
    args: [["star", "inout string", 0, STNAME], ["tjd_ut", "double"], ["iflag", "int"], ["xx", "out double[]", 6], serr],
    desc: "Position of a fixed star, UT; star returns the full name." },
  fixstar_mag: { ret: ["int", "retflag"], err: "ERR",
    args: [["star", "inout string", 0, STNAME], ["mag", "out double"], serr],
    desc: "Magnitude of a fixed star." },
  fixstar2: { ret: ["int", "retflag"], err: "ERR",
    args: [["star", "inout string", 0, STNAME], ["tjd", "double"], ["iflag", "int"], ["xx", "out double[]", 6], serr],
    desc: "Position of a fixed star, ET (faster with many stars)." },
  fixstar2_ut: { ret: ["int", "retflag"], err: "ERR",
    args: [["star", "inout string", 0, STNAME], ["tjd_ut", "double"], ["iflag", "int"], ["xx", "out double[]", 6], serr],
    desc: "Position of a fixed star, UT (faster with many stars)." },
  fixstar2_mag: { ret: ["int", "retflag"], err: "ERR",
    args: [["star", "inout string", 0, STNAME], ["mag", "out double"], serr],
    desc: "Magnitude of a fixed star (faster with many stars)." },
  // 6. eclipses and occultations; tret[10], attr[20] (swephprg3.md:2751-2752),
  // geopos[10] of the "where" functions (swephprg3.md:2705)
  sol_eclipse_when_loc: { ret: ["int", "retflag"], err: "ERR",
    args: [["tjd_start", "double"], ["ifl", "int"], geopos3, tret10, attr20, ["backward", "bool"], serr],
    desc: "Next solar eclipse visible at a place." },
  sol_eclipse_when_glob: { ret: ["int", "retflag"], err: "ERR",
    args: [["tjd_start", "double"], ["ifl", "int"], ["ifltype", "int"], tret10, ["backward", "bool"], serr],
    desc: "Next solar eclipse anywhere on Earth." },
  sol_eclipse_how: { ret: ["int", "retflag"], err: "ERR",
    args: [["tjd", "double"], ["ifl", "int"], geopos3, attr20, serr],
    desc: "Attributes of a solar eclipse at a time and place." },
  sol_eclipse_where: { ret: ["int", "retflag"], err: "ERR",
    args: [["tjd", "double"], ["ifl", "int"], ["geopos", "out double[]", 10], attr20, serr],
    desc: "Place of the central line of a solar eclipse at a time." },
  lun_occult_when_loc: { ret: ["int", "retflag"], err: "ERR",
    args: [["tjd_start", "double"], ["ipl", "int"], ["starname", "inout string", 0, STNAME], ["ifl", "int"], geopos3, tret10, attr20, ["backward", "bool"], serr],
    desc: "Next occultation of a body or star by the Moon visible at a place." },
  lun_occult_when_glob: { ret: ["int", "retflag"], err: "ERR",
    args: [["tjd_start", "double"], ["ipl", "int"], ["starname", "inout string", 0, STNAME], ["ifl", "int"], ["ifltype", "int"], tret10, ["backward", "bool"], serr],
    desc: "Next occultation of a body or star by the Moon anywhere on Earth." },
  lun_occult_where: { ret: ["int", "retflag"], err: "ERR",
    args: [["tjd", "double"], ["ipl", "int"], ["starname", "inout string", 0, STNAME], ["ifl", "int"], ["geopos", "out double[]", 10], attr20, serr],
    desc: "Place of the central line of a lunar occultation at a time." },
  lun_eclipse_when: { ret: ["int", "retflag"], err: "ERR",
    args: [["tjd_start", "double"], ["ifl", "int"], ["ifltype", "int"], tret10, ["backward", "bool"], serr],
    desc: "Next lunar eclipse." },
  lun_eclipse_when_loc: { ret: ["int", "retflag"], err: "ERR",
    args: [["tjd_start", "double"], ["ifl", "int"], geopos3, tret10, attr20, ["backward", "bool"], serr],
    desc: "Next lunar eclipse visible at a place." },
  lun_eclipse_how: { ret: ["int", "retflag"], err: "ERR",
    args: [["tjd_ut", "double"], ["ifl", "int"], geopos3, attr20, serr],
    desc: "Attributes of a lunar eclipse at a time." },
  // 8. risings, phenomena, heliacal events
  rise_trans: { ret: ["int", "retflag"], err: "ERR",
    args: [["tjd_ut", "double"], ["ipl", "int"], ["starname", "inout string", 0, STNAME], ["epheflag", "int"], ["rsmi", "int"], geopos3, ["atpress", "double"], ["attemp", "double"], ["tret", "out double"], serr],
    desc: "Next rising, setting or meridian transit; retflag -2: the body does not rise or set (circumpolar)." },
  rise_trans_true_hor: { ret: ["int", "retflag"], err: "ERR",
    args: [["tjd_ut", "double"], ["ipl", "int"], ["starname", "inout string", 0, STNAME], ["epheflag", "int"], ["rsmi", "int"], geopos3, ["atpress", "double"], ["attemp", "double"], ["horhgt", "double"], ["tret", "out double"], serr],
    desc: "Like rise_trans() with the height horhgt of the local horizon." },
  pheno: { ret: ["int", "retflag"], err: "ERR",
    args: [["tjd", "double"], ["ipl", "int"], ["iflag", "int"], attr20, serr],
    desc: "Phase angle, phase, elongation, diameter, magnitude, ET." },
  pheno_ut: { ret: ["int", "retflag"], err: "ERR",
    args: [["tjd_ut", "double"], ["ipl", "int"], ["iflag", "int"], attr20, serr],
    desc: "Phase angle, phase, elongation, diameter, magnitude, UT." },
  azalt: { ret: ["void"],
    args: [["tjd_ut", "double"], ["calc_flag", "int"], geopos3, ["atpress", "double"], ["attemp", "double"], ["xin", "double[]", 3], ["xaz", "out double[]", 3]],
    desc: "Azimuth, true and apparent altitude from ecliptic or equatorial coordinates." },
  // xout: 2 doubles (swephprg3.md:3701, swecl.c:2909-2917)
  azalt_rev: { ret: ["void"],
    args: [["tjd_ut", "double"], ["calc_flag", "int"], geopos3, ["xin", "double[]", 2], ["xout", "out double[]", 2]],
    desc: "Ecliptic or equatorial coordinates from azimuth and true altitude." },
  refrac: { ret: ["double"],
    args: [["inalt", "double"], ["atpress", "double"], ["attemp", "double"], ["calc_flag", "int"]],
    desc: "True altitude from apparent altitude or vice versa." },
  // dret: 4 doubles used, declare 20 (swephprg3.md:3753)
  refrac_extended: { ret: ["double"],
    args: [["inalt", "double"], ["geoalt", "double"], ["atpress", "double"], ["attemp", "double"], ["lapse_rate", "double"], ["calc_flag", "int"], ["dret", "out double[]", 4, 20]],
    desc: "Refraction for an observer above sea level; dret: true and apparent altitude, refraction, dip." },
  set_lapse_rate: { ret: ["void"], args: [["lapse_rate", "double"]],
    desc: "Sets the temperature lapse rate for azalt()." },
  // dret: "at least 50 doubles, of which 3 are used" (swephprg3.md:3812); the C
  // code writes dret[0] - dret[9] (measured with SE 3.00.01, all 10 returned)
  heliacal_ut: { ret: ["int", "retflag"], err: "ERR",
    args: [["tjdstart_ut", "double"], geopos3, datm4, dobs6, ["ObjectName", "string"], ["TypeEvent", "int"], ["iflag", "int"], ["dret", "out double[]", 10, 50], serr],
    desc: "Next heliacal event of a planet or star; dret[0] start, dret[1] optimum, dret[2] end of visibility." },
  // darr: 30 used (swephprg3.md:4014-4045), declare 50 (swephprg3.md:4008);
  // darr[30] (swehel.c:1865) is in dead code (if ((0)), swehel.c:1860)
  heliacal_pheno_ut: { ret: ["int", "retflag"], err: "ERR",
    args: [["tjd_ut", "double"], geopos3, datm4, dobs6, ["ObjectName", "string"], ["TypeEvent", "int"], ["helflag", "int"], ["darr", "out double[]", 30, 50], serr],
    desc: "Details of a heliacal event." },
  // dret: 8 used (swephprg3.md:3981-3988); retflag -2: object below the horizon
  vis_limit_mag: { ret: ["int", "retflag"], err: "ERR",
    args: [["tjdut", "double"], geopos3, datm4, dobs6, ["ObjectName", "string"], ["helflag", "int"], ["dret", "out double[]", 8, 50], serr],
    desc: "Limiting visual magnitude; retflag -2: object below the horizon." },
  // not in swephprg3.md; dret: 3 written (swehel.c:1584-1586, 1629-1631)
  heliacal_angle: { ret: ["int", "retflag"], err: "ERR",
    args: [["tjdut", "double"], ["dgeo", "double[]", 3], datm4, dobs6, ["helflag", "int"], ["mag", "double"], ["azi_obj", "double"], ["azi_sun", "double"], ["azi_moon", "double"], ["alt_moon", "double"], ["dret", "out double[]", 3, 50], serr],
    desc: "Critical heliacal angle (arcus visionis) of an object." },
  // not in swephprg3.md; dret: 1 written (swehel.c:1537)
  topo_arcus_visionis: { ret: ["int", "retflag"], err: "ERR",
    args: [["tjdut", "double"], ["dgeo", "double[]", 3], datm4, dobs6, ["helflag", "int"], ["mag", "double"], ["azi_obj", "double"], ["alt_obj", "double"], ["azi_sun", "double"], ["azi_moon", "double"], ["alt_moon", "double"], ["dret", "out double[]", 1, 50], serr],
    desc: "Topocentric arcus visionis of an object." },
  // 7. nodes, apsides, orbital elements; 6 doubles each (swephprg3.md:2477)
  nod_aps: { ret: ["int", "retflag"], err: "ERR",
    args: [["tjd_et", "double"], ["ipl", "int"], ["iflag", "int"], ["method", "int"], ["xnasc", "out double[]", 6], ["xndsc", "out double[]", 6], ["xperi", "out double[]", 6], ["xaphe", "out double[]", 6], serr],
    desc: "Nodes and apsides of a body, ET." },
  nod_aps_ut: { ret: ["int", "retflag"], err: "ERR",
    args: [["tjd_ut", "double"], ["ipl", "int"], ["iflag", "int"], ["method", "int"], ["xnasc", "out double[]", 6], ["xndsc", "out double[]", 6], ["xperi", "out double[]", 6], ["xaphe", "out double[]", 6], serr],
    desc: "Nodes and apsides of a body, UT." },
  // dret: 17 used, declare 50 (swephprg3.md:2588-2606)
  get_orbital_elements: { ret: ["int", "retflag"], err: "ERR",
    args: [["tjd_et", "double"], ["ipl", "int"], ["iflag", "int"], ["dret", "out double[]", 17, 50], serr],
    desc: "Osculating orbital elements of a body." },
  orbit_max_min_true_distance: { ret: ["int", "retflag"], err: "ERR",
    args: [["tjd_et", "double"], ["ipl", "int"], ["iflag", "int"], ["dmax", "out double"], ["dmin", "out double"], ["dtrue", "out double"], serr],
    desc: "Maximum, minimum and current distance of a body." },
  // 9. date and time
  date_conversion: { ret: ["int", "retflag"], err: "ERR",
    args: [["y", "int"], ["m", "int"], ["d", "int"], ["utime", "double"], ["c", "char"], ["tjd", "out double"]],
    desc: "Julian day of a date; c \"g\" Gregorian or \"j\" Julian calendar; retflag ERR if the date is invalid." },
  julday: { ret: ["double"],
    args: [["year", "int"], ["month", "int"], ["day", "int"], ["hour", "double"], ["gregflag", "gregflag", 0, 0, 1]],
    desc: "Julian day of a calendar date." },
  revjul: { ret: ["void"],
    args: [["jd", "double"], ["gregflag", "gregflag", 0, 0, 1], ["jyear", "out int"], ["jmon", "out int"], ["jday", "out int"], ["jut", "out double"]],
    desc: "Calendar date of a Julian day." },
  utc_to_jd: { ret: ["int", "retflag"], err: "ERR",
    args: [["iyear", "int"], ["imonth", "int"], ["iday", "int"], ["ihour", "int"], ["imin", "int"], ["dsec", "double"], ["gregflag", "gregflag"], ["dret", "out double[]", 2], serr],
    desc: "Julian days in TT (dret[0]) and UT1 (dret[1]) of a UTC date." },
  jdet_to_utc: { ret: ["void"],
    args: [["tjd_et", "double"], ["gregflag", "gregflag"], ["iyear", "out int"], ["imonth", "out int"], ["iday", "out int"], ["ihour", "out int"], ["imin", "out int"], ["dsec", "out double"]],
    desc: "UTC date of a Julian day in TT." },
  jdut1_to_utc: { ret: ["void"],
    args: [["tjd_ut", "double"], ["gregflag", "gregflag"], ["iyear", "out int"], ["imonth", "out int"], ["iday", "out int"], ["ihour", "out int"], ["imin", "out int"], ["dsec", "out double"]],
    desc: "UTC date of a Julian day in UT1." },
  utc_time_zone: { ret: ["void"],
    args: [["iyear", "int"], ["imonth", "int"], ["iday", "int"], ["ihour", "int"], ["imin", "int"], ["dsec", "double"], ["d_timezone", "double"], ["iyear_out", "out int"], ["imonth_out", "out int"], ["iday_out", "out int"], ["ihour_out", "out int"], ["imin_out", "out int"], ["dsec_out", "out double"]],
    desc: "Converts a date between a time zone and UTC (d_timezone in hours, east positive)." },
  deltat: { ret: ["double"], args: [["tjd", "double"]],
    desc: "Delta T in days." },
  deltat_ex: { ret: ["double"], args: [["tjd", "double"], ["iflag", "int"], serr],
    desc: "Delta T in days for an ephemeris flag; serr: warning." },
  time_equ: { ret: ["int", "retflag"], err: "ERR", args: [["tjd", "double"], ["te", "out double"], serr],
    desc: "Equation of time in days." },
  lmt_to_lat: { ret: ["int", "retflag"], err: "ERR",
    args: [["tjd_lmt", "double"], ["geolon", "double"], ["tjd_lat", "out double"], serr],
    desc: "Local apparent time from local mean time." },
  lat_to_lmt: { ret: ["int", "retflag"], err: "ERR",
    args: [["tjd_lat", "double"], ["geolon", "double"], ["tjd_lmt", "out double"], serr],
    desc: "Local mean time from local apparent time." },
  sidtime: { ret: ["double"], args: [["tjd_ut", "double"]],
    desc: "Sidereal time at Greenwich in hours." },
  sidtime0: { ret: ["double"], args: [["tjd_ut", "double"], ["eps", "double"], ["nut", "double"]],
    desc: "Sidereal time at Greenwich in hours, with given obliquity and nutation." },
  get_tid_acc: { ret: ["double"], args: [],
    desc: "Tidal acceleration of the Moon used." },
  set_tid_acc: { ret: ["void"], args: [["t_acc", "double"]],
    desc: "Sets the tidal acceleration of the Moon." },
  set_delta_t_userdef: { ret: ["void"], args: [["dt", "double"]],
    desc: "Sets a fixed Delta T in days (SE_DELTAT_AUTOMATIC: back to automatic)." },
  // 10. coordinates
  cotrans: { ret: ["void"], args: [["xpo", "double[]", 3], ["xpn", "out double[]", 3], ["eps", "double"]],
    desc: "Rotates coordinates by eps degrees (ecliptic <-> equator)." },
  cotrans_sp: { ret: ["void"], args: [["xpo", "double[]", 6], ["xpn", "out double[]", 6], ["eps", "double"]],
    desc: "Like cotrans(), with speeds." },
  // 12. sidereal
  set_sid_mode: { ret: ["void"], args: [["sid_mode", "int"], ["t0", "double", 0, 0, 0], ["ayan_t0", "double", 0, 0, 0]],
    desc: "Sets the ayanamsha (sidereal mode)." },
  get_ayanamsa_ex: { ret: ["int", "retflag"], err: "ERR",
    args: [["tjd_et", "double"], ["iflag", "int"], ["daya", "out double"], serr],
    desc: "Ayanamsha at a Julian day in ET." },
  get_ayanamsa_ex_ut: { ret: ["int", "retflag"], err: "ERR",
    args: [["tjd_ut", "double"], ["iflag", "int"], ["daya", "out double"], serr],
    desc: "Ayanamsha at a Julian day in UT." },
  get_ayanamsa: { ret: ["double"], args: [["tjd_et", "double"]],
    desc: "Ayanamsha (mean, without nutation) at a Julian day in ET." },
  get_ayanamsa_ut: { ret: ["double"], args: [["tjd_ut", "double"]],
    desc: "Ayanamsha (mean, without nutation) at a Julian day in UT." },
  get_ayanamsa_name: { ret: ["string"], args: [["isidmode", "int"]],
    desc: "Name of an ayanamsha." },
  set_topo: { ret: ["void"], args: [["geolon", "double"], ["geolat", "double"], ["geoalt", "double", 0, 0, 0]],
    desc: "Sets the observer's place for SEFLG_TOPOCTR." },
  // 13.-16. houses; cusps 13 (37 with "G"), ascmc 10 (swephprg3.md:5124-5125):
  // SE_NASCMC = 8 values are defined, but the C code also writes ascmc[9]
  // (declination of the Sun, swehouse.c:282) and ascmc[8] (sidereal loops to
  // i <= SE_NASCMC, swehouse.c:462, 614), so all 10 are returned. cusps and cusp_speed are read
  // with 37 values and cut to 13 for the house systems other than "G"
  // (swe3wasm.mjs)
  houses: { ret: ["int", "retflag"], err: "houses",
    args: [["tjd_ut", "double"], ["geolat", "double"], ["geolon", "double"], ["hsys", "char", 0, 0, "P"], ["cusps", "out double[]", 37], ["ascmc", "out double[]", 10]],
    desc: "House cusps and ascmc (Ascendant, MC ...); cusps[1] ... cusps[12] (with \"G\": cusps[36])." },
  houses_ex: { ret: ["int", "retflag"], err: "houses",
    args: [["tjd_ut", "double"], ["iflag", "int"], ["geolat", "double"], ["geolon", "double"], ["hsys", "char"], ["cusps", "out double[]", 37], ["ascmc", "out double[]", 10]],
    desc: "Like houses(), with iflag (SEFLG_SIDEREAL, SEFLG_NONUT)." },
  houses_ex2: { ret: ["int", "retflag"], err: "houses",
    args: [["tjd_ut", "double"], ["iflag", "int"], ["geolat", "double"], ["geolon", "double"], ["hsys", "char"], ["cusps", "out double[]", 37], ["ascmc", "out double[]", 10], ["cusp_speed", "out double[]", 37], ["ascmc_speed", "out double[]", 10], serr],
    desc: "Like houses_ex(), with the speeds of cusps and ascmc." },
  houses_armc: { ret: ["int", "retflag"], err: "houses",
    args: [["armc", "double"], ["geolat", "double"], ["eps", "double"], ["hsys", "char"], ["cusps", "out double[]", 37], ["ascmc", "out double[]", 10]],
    desc: "House cusps from ARMC and obliquity (no date)." },
  houses_armc_ex2: { ret: ["int", "retflag"], err: "houses",
    args: [["armc", "double"], ["geolat", "double"], ["eps", "double"], ["hsys", "char"], ["cusps", "out double[]", 37], ["ascmc", "out double[]", 10], ["cusp_speed", "out double[]", 37], ["ascmc_speed", "out double[]", 10], serr],
    desc: "Like houses_armc(), with the speeds of cusps and ascmc." },
  // no error return; serr: warning or error text (swehouse.c)
  house_pos: { ret: ["double"],
    args: [["armc", "double"], ["geolat", "double"], ["eps", "double"], ["hsys", "char"], ["xpin", "double[]", 2], serr],
    desc: "House position (1.0 ... 12.999) of a body with ecliptic longitude and latitude xpin." },
  house_name: { ret: ["string"], args: [["hsys", "char"]],
    desc: "Name of a house system." },
  gauquelin_sector: { ret: ["int", "retflag"], err: "ERR",
    args: [["t_ut", "double"], ["ipl", "int"], ["starname", "inout string", 0, STNAME], ["iflag", "int"], ["imeth", "int"], geopos3, ["atpress", "double"], ["attemp", "double"], ["dgsect", "out double"], serr],
    desc: "Gauquelin sector position (1.0 ... 36.999) of a body or star." },
  // 17. auxiliary functions
  set_interpolate_nut: { ret: ["void"], args: [["do_interpolate", "bool"]],
    desc: "Interpolation of nutation on or off." },
  degnorm: { ret: ["double"], args: [["x", "double"]], desc: "Normalizes degrees to 0 ... 360." },
  radnorm: { ret: ["double"], args: [["x", "double"]], desc: "Normalizes radians to 0 ... 2 pi." },
  rad_midp: { ret: ["double"], args: [["x1", "double"], ["x0", "double"]], desc: "Midpoint of two angles in radians." },
  deg_midp: { ret: ["double"], args: [["x1", "double"], ["x0", "double"]], desc: "Midpoint of two angles in degrees." },
  split_deg: { ret: ["void"],
    args: [["ddeg", "double"], ["roundflag", "int"], ["ideg", "out int"], ["imin", "out int"], ["isec", "out int"], ["dsecfr", "out double"], ["isgn", "out int"]],
    desc: "Splits degrees into degrees, minutes, seconds (and sign or zodiac sign)." },
  csnorm: { ret: ["int"], args: [["p", "int"]], desc: "Normalizes centiseconds to 0 ... 360 degrees." },
  difcsn: { ret: ["int"], args: [["p1", "int"], ["p2", "int"]], desc: "Difference p1 - p2 in centiseconds, 0 ... 360 degrees." },
  difdegn: { ret: ["double"], args: [["p1", "double"], ["p2", "double"]], desc: "Difference p1 - p2 in degrees, 0 ... 360." },
  difcs2n: { ret: ["int"], args: [["p1", "int"], ["p2", "int"]], desc: "Difference p1 - p2 in centiseconds, -180 ... 180 degrees." },
  difdeg2n: { ret: ["double"], args: [["p1", "double"], ["p2", "double"]], desc: "Difference p1 - p2 in degrees, -180 ... 180." },
  difrad2n: { ret: ["double"], args: [["p1", "double"], ["p2", "double"]], desc: "Difference p1 - p2 in radians, -pi ... pi." },
  csroundsec: { ret: ["int"], args: [["x", "int"]], desc: "Rounds centiseconds to seconds (29.5959 always down)." },
  d2l: { ret: ["int"], args: [["x", "double"]], desc: "Rounds a double to the nearest integer." },
  day_of_week: { ret: ["int"], args: [["jd", "double"]], desc: "Day of week, 0 = Monday." },
  cs2timestr: { ret: ["string"],
    args: [["t", "int"], ["sep", "char"], ["suppressZero", "bool"], ["a", "buf", 0, AS_MAXCH]],
    desc: "Time string \"hh:mm:ss\" of centiseconds." },
  cs2lonlatstr: { ret: ["string"],
    args: [["t", "int"], ["pchar", "char"], ["mchar", "char"], ["s", "buf", 0, AS_MAXCH]],
    desc: "Longitude or latitude string of centiseconds, e.g. \"8E33\"." },
  cs2degstr: { ret: ["string"], args: [["t", "int"], ["a", "buf", 0, AS_MAXCH]],
    desc: "Degree string of centiseconds." },
  // astronomical models (in-house testing, swephlib.c:4657); sdet has no
  // length limit in C, 32768 bytes are checked by the tests
  set_astro_models: { ret: ["void"], args: [["samod", "string"], ["iflag", "int"]],
    desc: "Sets the astronomical models of a version of Swiss Ephemeris, e.g. \"SE3.00\"." },
  // samod NULL: the models are not changed (swephlib.c:4663)
  get_astro_models: { ret: ["void"], args: [["samod", "nstring"], ["sdet", "out string", 0, 32768], ["iflag", "int"]],
    desc: "Description of the astronomical models used (after set_astro_models(samod) if samod is not null)." },
};

// The functions that use no state of the library: they have no context
// version swe_ctx_X() in swephexp.h (since SE 3.01.00), so they are no
// methods of Context (swe3wasm.mjs); all other functions are.
// test/context.test.mjs checks the list against the exports of the module.
export const stateless = ["get_library_path", "version", "refrac", "refrac_extended", "date_conversion", "julday",
  "revjul", "utc_time_zone", "cotrans", "cotrans_sp", "get_ayanamsa_name", "house_name", "degnorm", "radnorm",
  "rad_midp", "deg_midp", "csnorm", "difcsn", "difdegn", "difcs2n", "difdeg2n", "difrad2n", "csroundsec", "d2l",
  "day_of_week", "cs2timestr", "cs2lonlatstr", "cs2degstr"];

// Text of the JavaScript call and of the result of a function, for the
// documentation (tools/gen_docs.mjs) and the playground (examples/), e.g.
// callText("calc_ut"): "calc_ut(tjd_ut, ipl, iflag = SEFLG_SWIEPH | SEFLG_SPEED)",
// resultText("calc_ut"): "{ retflag, xx[6], serr }".
const INPUT_KINDS = new Set(["double", "int", "bool", "char", "gregflag", "string", "nstring", "inout string", "double[]"]);
// defaults that are constants
const DEFAULT_TEXT = { iflag: { [IFLAG]: "SEFLG_SWIEPH | SEFLG_SPEED" }, gregflag: { 1: "SE_GREG_CAL" } };
export function callText(name) {
  const inputs = signatures[name].args.filter((a) => INPUT_KINDS.has(a[1]));
  return `${name}(${inputs.map((a) => (a.length < 5 ? a[0] : `${a[0]} = ${DEFAULT_TEXT[a[0]]?.[a[4]] ?? JSON.stringify(a[4])}`)).join(", ")})`;
}

// the properties of the result object, in order, as [name, size] (size:
// number of elements of an array, undefined for a single value); null if
// the function returns its C return value directly (no outputs)
export function resultNames(name) {
  const sig = signatures[name];
  const [rtype, rname = rtype === "int" ? "retflag" : "retval"] = sig.ret;
  const outs = sig.args.filter((a) => (!INPUT_KINDS.has(a[1]) && a[1] !== "buf") || a[1] === "inout string").map((a) => [a[0], a[1] === "out double[]" ? a[2] : undefined]);
  if (outs.length === 0)
    return null;
  // the house functions return serr also where C has none (swe3wasm.mjs)
  if (sig.err === "houses" && !outs.some(([n]) => n === "serr"))
    outs.push(["serr", undefined]);
  return rtype === "void" ? outs : [[rname, undefined], ...outs];
}

export function resultText(name) {
  const names = resultNames(name);
  if (names === null)
    return { void: "undefined", int: "integer", double: "number", string: "string" }[signatures[name].ret[0]];
  const isHouses = signatures[name].err === "houses";
  return `{ ${names.map(([n, size]) => (size === undefined ? n : `${n}[${isHouses && (n === "cusps" || n === "cusp_speed") ? "13 or 37" : size}]`)).join(", ")} }`;
}
