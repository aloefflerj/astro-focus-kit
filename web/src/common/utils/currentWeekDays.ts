import moment from 'moment';
import { IDay } from '../types';

export const currentWeekDays = (): IDay[] => {
    const weekStart = moment().startOf('week');

    return Array.from({ length: 7 }, (_, index) => {
        const day = moment(weekStart).add(index, 'days');
        return {
            date: day.format('YYYY-MM-DD'),
            monthDay: day.format('DD'),
            weekDay: day.format('dddd'),
        };
    });
};
