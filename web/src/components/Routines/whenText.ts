import type { Routine } from '@afk/shared';
import { weekdaysText } from '../../common/utils/weekdays';

export const whenText = ({ days, monthly }: Routine): string =>
    monthly ? `Every month from day ${monthly.day}` : weekdaysText(days);
