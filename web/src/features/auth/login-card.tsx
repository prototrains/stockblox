import { BrandWordmark } from "@web/components/brand/brand-wordmark"
import { Button } from "@web/components/ui/button"
import { Card } from "@web/components/ui/card"
import { Field, FormError } from "@web/components/ui/field"
import { Input } from "@web/components/ui/input"
import { InputOTP, InputOTPSlot } from "@web/components/ui/input-otp"
import { PasswordInput } from "@web/components/ui/password-input"
import { OTP_LENGTH, type LoginStep } from "@web/features/auth/login-machine"
import { useLoginFlow } from "@web/features/auth/use-login-flow"
import { Icons } from "@web/lib/icons"

const SUBMIT_LABELS = {
  login: "Sign in",
  register: "Continue",
  verify: "Create account",
  "forgot-email": "Send reset code",
  "forgot-verify": "Verify code",
  "forgot-reset": "Reset password",
  "complete-oauth": "Finish sign-up",
} satisfies Record<LoginStep, string>

function stepSubtitle(step: LoginStep, email: string): string {
  switch (step) {
    case "login":
      return "Sign in to your Acquiblox account."
    case "register":
      return "Start scouting the market with Acquiblox."
    case "verify":
      return `Enter the code sent to ${email}.`
    case "forgot-email":
      return "Enter your email to reset your password."
    case "forgot-verify":
      return "If that email is registered, a code is on its way."
    case "forgot-reset":
      return "Choose a new password for your account."
    case "complete-oauth":
      return `Pick a username to finish signing up as ${email}.`
    default: {
      const unhandled: never = step
      throw new Error(`Unhandled login step ${String(unhandled)}`)
    }
  }
}

export function LoginCard({ redirectTo }: { redirectTo: string }) {
  const {
    step,
    values,
    generalError,
    googlePending,
    pending,
    fieldError,
    setField,
    selectStep,
    submit,
    signInWithGoogle,
  } = useLoginFlow(redirectTo)

  const isLogin = step === "login"
  const isCredentialStep = step === "login" || step === "register"

  return (
    <Card className="gap-0 px-6 py-6 shadow-2xl shadow-black/40">
      <div className="mb-6 flex flex-col items-center gap-3 text-center select-none">
        <BrandWordmark className="h-7 w-auto" />
        <p className="text-muted text-sm">{stepSubtitle(step, values.email)}</p>
      </div>

      <form
        onSubmit={(event) => {
          event.preventDefault()
          submit()
        }}
        className="flex flex-col gap-4"
      >
        <div key={step} className="rise-in grid gap-4">
          {isLogin && (
            <Field
              id="auth-identifier"
              label="Username or email"
              error={fieldError("identifier")}
            >
              <Input
                id="auth-identifier"
                value={values.identifier}
                onChange={(event) => setField("identifier", event.target.value)}
                autoComplete="username"
                icon={<Icons.User aria-hidden />}
              />
            </Field>
          )}

          {(step === "register" || step === "complete-oauth") && (
            <Field
              id="auth-username"
              label="Username"
              error={fieldError("username")}
            >
              <Input
                id="auth-username"
                value={values.username}
                onChange={(event) => setField("username", event.target.value)}
                autoComplete="username"
                icon={<Icons.User aria-hidden />}
              />
            </Field>
          )}

          {(step === "register" || step === "forgot-email") && (
            <Field id="auth-email" label="Email" error={fieldError("email")}>
              <Input
                id="auth-email"
                type="email"
                value={values.email}
                onChange={(event) => setField("email", event.target.value)}
                autoComplete="email"
                icon={<Icons.Mail aria-hidden />}
              />
            </Field>
          )}

          {isCredentialStep && (
            <Field
              id="auth-password"
              label="Password"
              error={fieldError("password")}
              labelAction={
                isLogin ? (
                  <button
                    type="button"
                    onClick={() => selectStep("forgot-email")}
                    className="text-muted hover:text-foreground text-xs transition-colors"
                  >
                    Forgot password?
                  </button>
                ) : undefined
              }
            >
              <PasswordInput
                id="auth-password"
                value={values.password}
                onChange={(event) => setField("password", event.target.value)}
                autoComplete={isLogin ? "current-password" : "new-password"}
                icon={<Icons.Lock aria-hidden />}
              />
            </Field>
          )}

          {(step === "verify" || step === "forgot-verify") && (
            <Field
              id="auth-otp"
              label="Verification code"
              error={fieldError("otpCode")}
            >
              <InputOTP
                id="auth-otp"
                length={OTP_LENGTH}
                value={values.otpCode}
                onValueChange={(value) => setField("otpCode", value)}
                className="justify-center"
              >
                {Array.from({ length: OTP_LENGTH }, (_unused, slotIndex) => (
                  <InputOTPSlot key={slotIndex} />
                ))}
              </InputOTP>
            </Field>
          )}

          {step === "forgot-reset" && (
            <Field
              id="auth-new-password"
              label="New password"
              error={fieldError("newPassword")}
            >
              <PasswordInput
                id="auth-new-password"
                value={values.newPassword}
                onChange={(event) =>
                  setField("newPassword", event.target.value)
                }
                autoComplete="new-password"
                icon={<Icons.Lock aria-hidden />}
              />
            </Field>
          )}
        </div>

        {generalError !== null && <FormError message={generalError} />}

        <div id="clerk-captcha" className="empty:hidden" />

        <Button
          type="submit"
          className="w-full"
          loading={pending && !googlePending}
          disabled={pending}
        >
          {SUBMIT_LABELS[step]}
        </Button>

        {(step === "forgot-email" ||
          step === "forgot-verify" ||
          step === "forgot-reset") && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="w-full"
            onClick={() => selectStep("login")}
          >
            Back to sign in
          </Button>
        )}

        {step === "verify" && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="w-full"
            onClick={() => selectStep("register")}
          >
            Back
          </Button>
        )}

        {isCredentialStep && (
          <>
            <div className="flex items-center gap-3">
              <div className="bg-border h-px flex-1" />
              <span className="text-muted text-xs select-none">or</span>
              <div className="bg-border h-px flex-1" />
            </div>
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={() => signInWithGoogle()}
              loading={googlePending}
              disabled={pending}
              icon={<Icons.Google aria-hidden />}
            >
              Continue with Google
            </Button>
          </>
        )}
      </form>

      {isCredentialStep && (
        <p className="text-muted mt-4 text-center text-sm select-none">
          {isLogin ? "No account yet? " : "Already have an account? "}
          <button
            type="button"
            onClick={() => selectStep(isLogin ? "register" : "login")}
            className="text-foreground font-medium underline"
          >
            {isLogin ? "Create one" : "Sign in"}
          </button>
        </p>
      )}
    </Card>
  )
}
