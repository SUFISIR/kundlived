#!/usr/bin/env python3
"""Generate tests/reference-phase2.json — the Phase 2 gate oracle.

Runs PyJHora 5.0.6 (research venv) for the golden chart + the 3 Phase 1
sanity charts and dumps every Phase 2 feature value. Where the site uses
the MEAN node but PyJHora defaults to the TRUE node, both variants are
dumped (keys *Mean / *True) so the gate can compare the site against the
mean-node variant and report any true-node differences honestly.
"""
import json, sys
import swisseph as swe
from jhora.panchanga import drik
from jhora import const, utils
from jhora.horoscope.chart import charts, house, strength, ashtakavarga, arudhas
from jhora.horoscope.dhasa.graha import ashtottari
from jhora.horoscope.dhasa.raasi import narayana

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

VARGA_FACTORS = [2, 3, 4, 7, 9, 10, 12, 30]


def pos_list(pos):
    return [[str(p), [int(s), float(d)]] for p, (s, d) in pos]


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


def varga_signs(pos, factor):
    vp = charts.divisional_positions_from_rasi_positions(pos, factor)
    return {str(p): [int(s), round(float(d), 4)] for p, (s, d) in vp}


def vimsopaka_manual(pos, amsa):
    """Mirror charts._vimsopaka_bala_of_planets with caller-supplied positions."""
    scores = const.vimsopaka_bala_scores
    p_d = [0] * 9
    p_d_s = [0.0] * 9
    cr = None
    for dcf in amsa.keys():
        vp = charts.divisional_positions_from_rasi_positions(pos, dcf)[:const._pp_count_upto_ketu]
        h_to_p = utils.get_house_planet_list_from_planet_positions(vp)
        if dcf == 1:
            cr = house._get_compound_relationships_of_planets(h_to_p)
        for p, (h, _) in vp:
            if p == const._ascendant_symbol:
                continue
            if h == const.moola_trikona_of_planets[p] or const.house_strengths_of_planets[p][h] > const._FRIEND:
                p_d[p] += 1
            if const.house_strengths_of_planets[p][h] == const._OWNER_RULER:
                vv = 20
            else:
                d = house.house_owner_from_planet_positions(vp, h)
                vv = scores[cr[p][d]]
            p_d_s[p] += amsa[dcf] * vv / 20
    return {p: [p_d[p], round(p_d_s[p], 4)] for p in range(9)}


def jd_to_date(jd_local):
    y, m, d, _h = utils.jd_to_gregorian(jd_local)
    return f"{int(y):04d}-{int(m):02d}-{int(d):02d}"


def run_chart(c):
    place = drik.Place(c['name'], c['lat'], c['lon'], c['tz'])
    jd = utils.julian_day_number(c['dob'], c['tob'])
    pos = charts.rasi_chart(jd, place)
    pos_mean = mean_node_positions(pos, jd, c['tz'])
    out = {'label': c['label'],
           'input': dict(year=c['dob'][0], month=c['dob'][1], day=c['dob'][2],
                         hour=c['tob'][0], minute=c['tob'][1], tzOffsetMinutes=c['tzMinutes'],
                         lat=c['lat'], lon=c['lon']),
           'jdLocal': jd}
    out['positionsTrue'] = pos_list(pos)
    out['positionsMean'] = pos_list(pos_mean)

    out['shadbala'] = strength.shad_bala(jd, place)
    out['ishtaKashta'] = strength._ishta_phala(jd, place)
    out['bhavaBala'] = strength.bhava_bala(jd, place)

    hpl = utils.get_house_planet_list_from_planet_positions(pos)
    bav, sav, _pr = ashtakavarga.get_ashtaka_varga(hpl)
    out['ashtakavarga'] = {'bav': bav, 'sav': sav}

    out['vargasTrue'] = {f: varga_signs(pos, f) for f in VARGA_FACTORS}
    out['vargasMean'] = {f: varga_signs(pos_mean, f) for f in VARGA_FACTORS}
    # D2 traditional (hora method 2) used by saptavargaja bala
    out['horaTraditional'] = {str(p): int(s) for p, (s, d) in charts.hora_chart(pos, chart_method=2)}

    out['vimsopakaTrue'] = {
        'shad': {str(k): v for k, v in charts.vimsopaka_shadvarga_of_planets(jd, place).items()},
        'sapta': {str(k): v for k, v in charts.vimsopaka_sapthavarga_of_planets(jd, place).items()},
    }
    out['vimsopakaMean'] = {
        'shad': vimsopaka_manual(pos_mean, const.shadvarga_amsa_vimsopaka),
        'sapta': vimsopaka_manual(pos_mean, const.sapthavarga_amsa_vimsopaka),
    }

    out['karakasTrue'] = house.chara_karakas(pos)
    out['karakasMean'] = house.chara_karakas(pos_mean)
    out['arudhasTrue'] = arudhas.bhava_arudhas_from_planet_positions(pos)
    out['arudhasMean'] = arudhas.bhava_arudhas_from_planet_positions(pos_mean)

    out['ashtottari'] = {
        'applicable': bool(ashtottari.applicability_check(pos)),
        'mahadasa': [[int(lord), jd_to_date(sjd)] for lord, sjd in ashtottari.ashtottari_mahadasa(jd, place).items()],
    }

    maha_only = const.MAHA_DHASA_DEPTH.MAHA_DHASA_ONLY
    seed_mean = narayana._seed_from_candidate_sign(pos_mean, pos_mean[0][1][0])
    rows_mean = narayana._narayana_dhasa_calculation(pos_mean, seed_mean, c['dob'], c['tob'], place,
                                                     dhasa_level_index=maha_only)
    rows_true = narayana._narayana_dhasa_calculation(pos, narayana._seed_from_candidate_sign(pos, pos[0][1][0]),
                                                     c['dob'], c['tob'], place, dhasa_level_index=maha_only)
    def fmt_rows(rows):
        return [[int(r[0][0]), jd_to_date(swe.julday(r[1][0], r[1][1], r[1][2], r[1][3])), r[2]] for r in rows]
    out['narayanaMean'] = fmt_rows(rows_mean)
    out['narayanaTrue'] = fmt_rows(rows_true)
    out['narayanaSeedMean'] = int(seed_mean)

    out['sunrise'] = drik.sunrise(jd, place)[0]
    out['sunset'] = drik.sunset(jd, place)[0]
    out['midnight'] = drik.midnight(jd, place)
    out['bhaavaMadhya1'] = drik.bhaava_madhya(jd, place, bhava_method=1)
    out['bhaavaMadhya2'] = drik.bhaava_madhya(jd, place, bhava_method=2)
    out['declinations'] = drik.declination_of_planets(jd, place)
    return out


def main():
    data = {'charts': [run_chart(c) for c in CHARTS]}
    # D2 parivritti-even-reverse lookup table (rasi, hora) -> sign
    tbl = utils.parivritti_even_reverse(2, 1)
    data['d2ParivrittiTable'] = [[int(r), int(h), int(s)] for r, h, s in tbl]
    with open('tests/reference-phase2.json', 'w') as f:
        json.dump(data, f, indent=1)
    print('WROTE tests/reference-phase2.json')


if __name__ == '__main__':
    main()
