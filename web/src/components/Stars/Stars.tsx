import style from './Stars.module.scss';

/** The night sky. It fills the window, or the nearest parent with `contain: paint`. */
export function Stars() {
    return (
        <div className={style.bgAnimation}>
            <div className={style.stars}></div>
            <div className={style.stars2}></div>
            <div className={style.stars3}></div>
            <div className={style.stars4}></div>
        </div>
    );
}
