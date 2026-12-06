#!/usr/bin/env python3
"""Generate tests/reference-stageA.json — Stage A gate oracle (PyJHora 5.0.6).

Covers: Prastara Ashtakavarga + Sodhya Pinda (golden + 3 sanity charts,
mean-node positions, same construction as gen_reference_phase2.py), and
the Daily additions for three place/dates: Gauri Choghadiya, Shubha Hora,
Trikalam (Rahu/Yamaganda/Gulika), Tara Bala good-star sets, Chandra Bala
(for the golden chart's Virgo Moon as janma rasi), Panchaka period,
Bhadra (Vishti) windows sampled from karana(), a week of sunrise/sunset/
moonrise/moonset, and Sankranti dates.
"""
import json
import swisseph as swe
from jhora.panchanga import drik
from jhora import const, utils
from jhora.horoscope.chart import charts, ashtakavarga

drik.set_ayanamsa_mode('LAHIRI')
FLAGS = swe.FLG_SWIEPH | swe.FLG_SIDEREAL | swe.FLG_TRUEPOS | swe.FLG_NOGDEFL | swe.FLG_NONUT | swe.FLG_SPEED
swe.set_sid_mode(swe.SIDM_LAHIRI)

CHARTS = [
    dict(label='golden', name='Hisar', lat=29.1492, lon=75.7217, tz=5.5,
         dob=(1996, 5, 29), tob=(16, 59, 0), tzMinutes=330),
    dict(label='sanity-1950-delhi', name='Delhi', lat=28.6139, lon=77.2090, tz=5.5,
         dob=(1950, 1, 26), tob=(10, 18, 0), tzMinutes=330),
    dict(label='sanity-2000-london', name='London', lat=51.5074, lon=-0.1278, tz=0.0,
         dob=(2000, 1, 1), tob=(12, 0, 0), tzMinutes=0),
    dict(label='sanity-1985-chennai', name='Chennai', lat=13.0827, lon=80.2707, tz=5.5,
         dob=(1985, 4, 14), tob=(6, 45, 0), tzMinutes=330),
]


def mean_node_positions(pos, jd_local, tz):
    jd_ut = jd_local - tz / 24.0
    rahu_abs = swe.calc_ut(jd_ut, swe.MEAN_NODE, FLAGS)[0][0] % 360.0
    out = []
    for p, (s, d) in pos:
        if p == 7:
            out.append([p, [int(rahu_abs // 30), rahu_abs % 30]])
        elif p == 8:
            ka = (rahu_abs + 180.0) % 360.0
            out.append([p, [int(ka // 30), ka % 30]])
        else:
            out.append([p, [s, d]])
    return out


def chart_1d(pos):
    cells = [''] * 12
    for p, (s, d) in pos:
        label = 'L' if p == 'L' else str(p)
        cells[s] = (cells[s] + '/' + label) if cells[s] else label
    return cells


def run_chart(c):
    place = drik.Place(c['name'], c['lat'], c['lon'], c['tz'])
    jd = utils.julian_day_number(c['dob'], c['tob'])
    pos = charts.rasi_chart(jd, place)
    pos_mean = mean_node_positions(pos, jd, c['tz'])
    hpl = utils.get_house_planet_list_from_planet_positions(pos_mean)
    bav, sav, prastara = ashtakavarga.get_ashtaka_varga(hpl)
    raasi_p, graha_p, sodhya_p = ashtakavarga.sodhaya_pindas(bav, chart_1d(pos_mean))
    return {
        'label': c['label'],
        'input': dict(year=c['dob'][0], month=c['dob'][1], day=c['dob'][2],
                      hour=c['tob'][0], minute=c['tob'][1], tzOffsetMinutes=c['tzMinutes'],
                      lat=c['lat'], lon=c['lon']),
        'prastara': prastara,
        'raasiPindas': raasi_p, 'grahaPindas': graha_p, 'sodhyaPindas': sodhya_p,
    }


DAYS = [
    dict(label='hisar-2026-12-07', name='Hisar', lat=29.1492, lon=75.7217, tz=5.5, date=(2026, 12, 7)),
    dict(label='delhi-2026-01-15', name='Delhi', lat=28.6139, lon=77.2090, tz=5.5, date=(2026, 1, 15)),
    dict(label='london-2026-06-21', name='London', lat=51.5074, lon=-0.1278, tz=0.0, date=(2026, 6, 21)),
]


def dms_to_hours(s):
    # PyJHora to_dms strings look like "7:12:3.4" (h:m:s)
    parts = str(s).replace(' ', '').split(':')
    if len(parts) < 2:
        return float(parts[0])
    h = float(parts[0]); m = float(parts[1]); sec = float(parts[2]) if len(parts) > 2 else 0.0
    return h + m / 60.0 + sec / 3600.0


def run_day(d):
    place = drik.Place(d['name'], d['lat'], d['lon'], d['tz'])
    # panchaka_rahitha is probed FIRST, with a fresh ayanamsa set: its
    # components sit near boundaries and PyJHora keeps global Swiss
    # state, so probing it after other calls can shift its output
    # (observed in practice). Everything else is probed after.
    drik.set_ayanamsa_mode('LAHIRI')
    jd_day0 = utils.julian_day_number(d['date'], (8, 0, 0))
    rahitha = [[int(r), float(b), float(e)] for r, b, e in drik.panchaka_rahitha(jd_day0, place)]
    # Raw components per window (for the classical-formula cross-check):
    _ulm = drik.udhaya_lagna_muhurtha(jd_day0, place)
    _jm = int(jd_day0 + 0.5) - 0.5
    rahitha_components = []
    for _asc, _b, _e in _ulm:
        _jw = _jm + _b / 24.0
        rahitha_components.append([int(_asc), int(drik.tithi(_jw, place)[0]),
                                   int(drik.nakshatra(_jw, place)[0]), int(drik.vaara(_jw, place))])
    jd = utils.julian_day_number(d['date'], (0, 0, 0))
    # PyJHora's vaara is sunrise-based: at local midnight it still returns
    # the previous vedic weekday, which would pair Monday's sunrise with
    # Sunday's tables. The panchanga convention (and this site's) pairs the
    # civil date's sunrise with the civil weekday, so the table-driven
    # functions are probed at a daytime JD of the same date.
    jd_day = utils.julian_day_number(d['date'], (8, 0, 0))
    out = {'label': d['label'],
           'input': dict(year=d['date'][0], month=d['date'][1], day=d['date'][2],
                         tzOffsetMinutes=int(d['tz'] * 60), lat=d['lat'], lon=d['lon'])}
    out['vaara'] = drik.vaara(jd_day, place)
    out['choghadiya'] = [[int(t), dms_to_hours(b), dms_to_hours(e)] for t, b, e in drik.gauri_choghadiya(jd_day, place)]
    out['hora'] = [[int(t), dms_to_hours(b), dms_to_hours(e)] for t, b, e in drik.shubha_hora(jd_day, place)]
    out['trikalam'] = {opt: [dms_to_hours(x) for x in drik.trikalam(jd_day, place, opt)]
                       for opt in ('raahu kaalam', 'gulikai', 'yamagandam')}
    out['taraGoodBirthStars'] = drik.thaaraabalam(jd_day, place)
    out['todaysNakshatra'] = drik.nakshatra(jd_day, place)[0]
    # Bhadra: sample karana every 20 minutes of the civil day (local frame)
    samples = []
    for k in range(0, 73):
        j = jd + k * (20.0 / 1440.0)
        samples.append([round(k * 20.0 / 60.0, 4), int(drik.karana(j, place)[0])])
    out['karanaSamples'] = samples
    # Panchaka period after this date
    ps, pe = drik.next_panchaka_days(jd, place)
    out['panchakaNext'] = {'start': list(ps), 'end': list(pe)}
    # Panchaka Rahitha remainder codes per rising-sign window (probed
    # fresh at the top of run_day — see note there)
    out['rahitha'] = rahitha
    out['rahithaComponents'] = rahitha_components
    return out


def run_month():
    place = drik.Place('Hisar', 29.1492, 75.7217, 5.5)
    rows = []
    for day in range(1, 8):
        jd = utils.julian_day_number((2026, 12, day), (0, 0, 0))
        rows.append({
            'day': day,
            'sunrise': drik.sunrise(jd, place)[0], 'sunset': drik.sunset(jd, place)[0],
            'moonrise': drik.moonrise(jd, place)[0], 'moonset': drik.moonset(jd, place)[0],
        })
    return rows


def run_sankranti():
    place = drik.Place('Hisar', 29.1492, 75.7217, 5.5)
    out = []
    for date in [(2026, 1, 1), (2026, 3, 1), (2026, 5, 1), (2026, 8, 1), (2026, 11, 1)]:
        nxt = drik.next_sankranti_date(date, place)
        out.append({'from': list(date), 'next': list(nxt)})
    return out


def main():
    data = {
        'charts': [run_chart(c) for c in CHARTS],
        'days': [run_day(d) for d in DAYS],
        'monthHisarDec2026': run_month(),
        'sankranti': run_sankranti(),
        # Chandra Bala reference: janma rasi = Moon sign at the golden birth jd
        'chandraBalaGoldenJanma': None,
    }
    place = drik.Place('Hisar', 29.1492, 75.7217, 5.5)
    jd_birth = utils.julian_day_number((1996, 5, 29), (16, 59, 0))
    data['chandraBalaGoldenJanma'] = drik.chandrabalam(jd_birth, place)
    with open('tests/reference-stageA.json', 'w') as f:
        json.dump(data, f, indent=1)
    print('WROTE tests/reference-stageA.json')


if __name__ == '__main__':
    main()
