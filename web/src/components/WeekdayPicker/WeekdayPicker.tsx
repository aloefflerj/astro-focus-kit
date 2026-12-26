import { WEEKDAYS } from '../../common/utils/weekdays';
import forms from '../../common/css/forms.module.scss';
import style from './WeekdayPicker.module.scss';

interface Props {
    legend: string;
    days: number[];
    onChange: (days: number[]) => void;
}

export function WeekdayPicker({ legend, days, onChange }: Props) {
    const toggle = (day: number) =>
        onChange(
            days.includes(day)
                ? days.filter(other => other !== day)
                : [...days, day].sort()
        );

    return (
        <fieldset className={style.weekdays}>
            <legend>{legend}</legend>
            {WEEKDAYS.map((label, day) => (
                <label key={label} className={forms.check}>
                    <input
                        type='checkbox'
                        checked={days.includes(day)}
                        onChange={() => toggle(day)}
                    />
                    {label}
                </label>
            ))}
        </fieldset>
    );
}
