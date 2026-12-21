import classNames from "classnames";

import styles from "./segmented.module.css";

export interface SegmentedOption<T extends string> {
  value: T;
  label: React.ReactNode;
}

interface Props<T extends string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  // tabs switch what's shown (map | spotlight); a choice sets something (casual | competitive)
  kind: "tabs" | "choice";
  className?: string;
  "aria-label"?: string;
}

// A row of options with the selected one filled in black
export default function Segmented<T extends string>({
  options,
  value,
  onChange,
  kind,
  className,
  "aria-label": ariaLabel,
}: Props<T>) {
  const tabs = kind === "tabs";
  return (
    <div
      className={classNames(styles.segmented, className)}
      role={tabs ? "tablist" : "radiogroup"}
      aria-label={ariaLabel}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            role={tabs ? "tab" : "radio"}
            {...(tabs ? { "aria-selected": selected } : { "aria-checked": selected })}
            className={classNames(styles.option, { [styles.active]: selected })}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
