import classNames from "classnames";

import styles from "./credits.module.css";

interface Props {
  className?: string;
}

// credit for the icon sets the board uses (phosphor and tabler are both MIT)
export default function Credits({ className }: Props) {
  return (
    <footer className={classNames(styles.credits, className)}>
      icons by{" "}
      <a href="https://phosphoricons.com" target="_blank" rel="noreferrer">
        phosphor icons
      </a>{" "}
      and{" "}
      <a href="https://tabler.io/icons" target="_blank" rel="noreferrer">
        tabler icons
      </a>
    </footer>
  );
}
