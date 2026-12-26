import moment from 'moment';

/** Accepts a YYYY-MM-DD day or an instant in milliseconds. */
export const getWeekTitle = (date: string | number) => {
    const weekStart = moment(date).startOf('week');
    const weekEnd = moment(date).endOf('week');
    return `${weekStart.format('DD MMM')} » ${weekEnd.format('DD MMM')}`;
};
