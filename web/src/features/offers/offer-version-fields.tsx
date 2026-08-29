import { useId } from "react"

import type { OfferPaymentKind } from "@shared/deals"
import { Field } from "@web/components/ui/field"
import { Input } from "@web/components/ui/input"
import { RadioGroup, RadioGroupItem } from "@web/components/ui/radio-group"
import { Switch } from "@web/components/ui/switch"
import { Textarea } from "@web/components/ui/textarea"
import {
  isUsdPaymentKind,
  MAX_OFFER_DEAL_INFO_LENGTH,
  MAX_OFFER_PAYMENT_NOTE_LENGTH,
  MAX_OFFER_TITLE_LENGTH,
  USD_PAYMENT_KINDS,
  type OfferVersionErrors,
  type OfferVersionForm,
} from "@web/features/offers/offer-form"
import { OFFER_PAYMENT_SHORT_LABELS } from "@web/lib/display"

interface PaymentOptionProps {
  id: string
  kind: OfferPaymentKind
  label: string
}

function PaymentOption({ id, kind, label }: PaymentOptionProps) {
  return (
    <label
      htmlFor={id}
      className="focus-within:ring-ring/50 has-data-checked:border-primary/40 has-data-checked:bg-primary/15 has-data-checked:text-primary flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-sm transition-colors focus-within:ring-3 hover:bg-white/3"
    >
      <RadioGroupItem id={id} value={kind} />
      <span>{label}</span>
    </label>
  )
}

interface OfferVersionFieldsProps {
  form: OfferVersionForm
  errors: OfferVersionErrors
  onChange: (next: OfferVersionForm) => void
}

export function OfferVersionFields({
  form,
  errors,
  onChange,
}: OfferVersionFieldsProps) {
  const fieldId = useId()
  const isRobux = form.paymentKind === "robux"

  function patch(changes: Partial<OfferVersionForm>) {
    onChange({ ...form, ...changes })
  }

  return (
    <div className="grid gap-4">
      <Field id={`${fieldId}-title`} label="Title" error={errors.title}>
        <Input
          id={`${fieldId}-title`}
          value={form.title}
          onChange={(event) => patch({ title: event.target.value })}
          placeholder="Strategic acquisition: 100% buyout"
          maxLength={MAX_OFFER_TITLE_LENGTH}
        />
      </Field>

      <Field
        id={`${fieldId}-percentage`}
        label="Equity / stake %"
        error={errors.percentage}
      >
        <div className="flex items-center gap-3">
          <Input
            id={`${fieldId}-percentage`}
            value={form.percentage}
            onChange={(event) => patch({ percentage: event.target.value })}
            inputMode="numeric"
            className="tabular max-w-24 text-right"
          />
          <span className="text-muted text-xs select-none">
            0 = no equity, 100 = full acquisition
          </span>
        </div>
      </Field>

      <fieldset className="grid gap-2">
        <legend className="text-sm font-medium select-none">
          Payment method
        </legend>
        <p className="text-muted -mt-1 text-xs select-none">
          StockBlox does not facilitate payments. Use the method you both agree
          on off-platform.
        </p>
        <RadioGroup
          value={form.paymentKind}
          onValueChange={(value) => {
            if (value === "robux" || isUsdPaymentKind(value)) {
              patch({ paymentKind: value })
            }
          }}
          className="mt-1 flex flex-col gap-3 sm:flex-row sm:items-start"
        >
          <div className="flex-1">
            <p className="text-foreground/70 mb-2 text-xs font-semibold select-none">
              Pay with USD
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              {USD_PAYMENT_KINDS.map((kind) => (
                <PaymentOption
                  key={kind}
                  id={`${fieldId}-payment-${kind}`}
                  kind={kind}
                  label={OFFER_PAYMENT_SHORT_LABELS[kind]}
                />
              ))}
            </div>
          </div>
          <div className="sm:w-44">
            <p className="text-foreground/70 mb-2 text-xs font-semibold select-none">
              Or Robux
            </p>
            <PaymentOption
              id={`${fieldId}-payment-robux`}
              kind="robux"
              label={OFFER_PAYMENT_SHORT_LABELS.robux}
            />
          </div>
        </RadioGroup>
      </fieldset>

      <Field
        id={`${fieldId}-amount`}
        label={isRobux ? "Amount (Robux)" : "Amount (USD)"}
        error={errors.paymentAmount}
      >
        <Input
          id={`${fieldId}-amount`}
          value={form.paymentAmount}
          onChange={(event) => patch({ paymentAmount: event.target.value })}
          inputMode="numeric"
          placeholder={isRobux ? "10000" : "5000"}
          className="tabular max-w-48"
        />
      </Field>

      <Field id={`${fieldId}-payment-note`} label="Payment note (optional)">
        <Input
          id={`${fieldId}-payment-note`}
          value={form.paymentNote}
          onChange={(event) => patch({ paymentNote: event.target.value })}
          maxLength={MAX_OFFER_PAYMENT_NOTE_LENGTH}
          placeholder="Schedule, milestones, escrow expectations..."
        />
      </Field>

      <div className="flex items-start justify-between gap-3 rounded-lg border px-3 py-3">
        <div>
          <label
            htmlFor={`${fieldId}-liveops`}
            className="text-sm font-medium select-none"
          >
            Providing LiveOps?
          </label>
          <p className="text-muted text-xs">
            Will you keep operating the game after acquisition (events, updates,
            community)?
          </p>
        </div>
        <Switch
          id={`${fieldId}-liveops`}
          checked={form.provideLiveOps}
          onCheckedChange={(checked) => patch({ provideLiveOps: checked })}
        />
      </div>

      <Field
        id={`${fieldId}-deal-info`}
        label="Deal info"
        error={errors.dealInfo}
      >
        <Textarea
          id={`${fieldId}-deal-info`}
          value={form.dealInfo}
          onChange={(event) => patch({ dealInfo: event.target.value })}
          maxLength={MAX_OFFER_DEAL_INFO_LENGTH}
          placeholder="Explain the terms, milestones, IP handover, expectations, transition support..."
          className="min-h-32"
        />
      </Field>
    </div>
  )
}
