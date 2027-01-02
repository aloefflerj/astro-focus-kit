import { Swamper } from '@afk/shared/team';
import astrowizzy from '../../assets/img/swampers/astrowizzy.svg';
import axocat from '../../assets/img/swampers/axocat.svg';
import bearish from '../../assets/img/swampers/bearish.svg';
import climzy from '../../assets/img/swampers/climzy.svg';
import monaut from '../../assets/img/swampers/monaut.svg';
import pantuck from '../../assets/img/swampers/pantuck.svg';
import saevil from '../../assets/img/swampers/saevil.svg';
import starik from '../../assets/img/swampers/starik.png';
import axocatStanding from '../../assets/img/swampers/standing/axocat.png';
import bearishStanding from '../../assets/img/swampers/standing/bearish.png';
import climzyStanding from '../../assets/img/swampers/standing/climzy.png';
import monautStanding from '../../assets/img/swampers/standing/monaut.png';
import pantuckStanding from '../../assets/img/swampers/standing/pantuck.png';
import saevilStanding from '../../assets/img/swampers/standing/saevil.png';
import starikStanding from '../../assets/img/swampers/standing/starik.png';
import wizard from '../../assets/img/wizard-landing-page.png';

/** The drawings have a dark frame, which this leaves out. */
const filled = (svg: string) => `${svg}#svgView(viewBox(12,1,1000,1000))`;

export const portraits: Record<Swamper, string> = {
    astrowizzy: filled(astrowizzy),
    axocat: filled(axocat),
    bearish: filled(bearish),
    climzy: filled(climzy),
    monaut: filled(monaut),
    pantuck: filled(pantuck),
    saevil: filled(saevil),
    starik,
};

/** Without the night and the hill, to stand on the ground of a page. */
export const standing: Record<Swamper, string> = {
    astrowizzy: wizard,
    axocat: axocatStanding,
    bearish: bearishStanding,
    climzy: climzyStanding,
    monaut: monautStanding,
    pantuck: pantuckStanding,
    saevil: saevilStanding,
    starik: starikStanding,
};
