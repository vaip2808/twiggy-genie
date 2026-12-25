const MAX_QUANTITY = 50;

interface Props {
  name: string;
  quantity: number;
  disabled: boolean;
  onQuantity: (quantity: number) => void;
}

/** How many of a dish are in the cart. */
export function Stepper({ name, quantity, disabled, onQuantity }: Props) {
  return (
    <span className="stepper" role="group" aria-label={`Quantity of ${name}`}>
      <button
        disabled={disabled}
        aria-label={quantity === 1 ? `Remove ${name}` : "One less"}
        onClick={() => onQuantity(quantity - 1)}
      >
        −
      </button>
      <output>
        <span key={quantity}>{quantity}</span>
      </output>
      <button
        disabled={disabled || quantity >= MAX_QUANTITY}
        aria-label="One more"
        onClick={() => onQuantity(quantity + 1)}
      >
        +
      </button>
    </span>
  );
}
