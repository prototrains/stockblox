import { useSignIn, useSignUp } from "@clerk/react"
import type { SignInFields, SignUpFields } from "@clerk/react/types"
import { useNavigate } from "@tanstack/react-router"
import { useEffect, useReducer } from "react"

import { clerkErrorMessage } from "@web/features/auth/clerk-errors"
import {
  INITIAL_LOGIN_STATE,
  loginReducer,
  validateLoginStep,
  type LoginField,
  type LoginStep,
} from "@web/features/auth/login-machine"

const ADDITIONAL_VERIFICATION_MESSAGE = "Additional verification is required."
const INCOMPLETE_ACCOUNT_MESSAGE =
  "Account could not be completed. Check your details."
const GOOGLE_FAILURE_MESSAGE = "Google sign-in failed. Try again."

function clerkFieldMessage(
  field: LoginField,
  step: LoginStep,
  signInFields: SignInFields,
  signUpFields: SignUpFields
): string | undefined {
  switch (field) {
    case "identifier":
      return signInFields.identifier?.message
    case "username":
      return signUpFields.username?.message
    case "email":
      return step === "register"
        ? signUpFields.emailAddress?.message
        : undefined
    case "password":
      return step === "login"
        ? signInFields.password?.message
        : signUpFields.password?.message
    case "newPassword":
      return signInFields.password?.message
    case "otpCode":
      return step === "verify"
        ? signUpFields.code?.message
        : signInFields.code?.message
    default: {
      const unhandled: never = field
      throw new Error(`Unhandled login field ${String(unhandled)}`)
    }
  }
}

export function useLoginFlow(redirectTo: string) {
  const {
    signIn,
    errors: signInErrors,
    fetchStatus: signInFetchStatus,
  } = useSignIn()
  const {
    signUp,
    errors: signUpErrors,
    fetchStatus: signUpFetchStatus,
  } = useSignUp()
  const navigate = useNavigate()
  const [state, dispatch] = useReducer(loginReducer, INITIAL_LOGIN_STATE)

  const oauthEmail =
    state.step === "login" &&
    signUp.status === "missing_requirements" &&
    !signUp.hasPassword &&
    signUp.emailAddress !== null &&
    signUp.emailAddress.length > 0
      ? signUp.emailAddress
      : null
  const oauthUsername = signUp.username

  useEffect(() => {
    if (oauthEmail === null) return
    dispatch({
      type: "oauth-continuation-detected",
      email: oauthEmail,
      username: oauthUsername,
    })
  }, [oauthEmail, oauthUsername])

  const pending =
    signInFetchStatus === "fetching" ||
    signUpFetchStatus === "fetching" ||
    state.googlePending

  function failWithClerkError(error: unknown) {
    dispatch({ type: "submit-failed", message: clerkErrorMessage(error) })
  }

  async function finalizeSignIn() {
    const finalized = await signIn.finalize()
    if (finalized.error !== null) {
      failWithClerkError(finalized.error)
      return
    }
    void navigate({ href: redirectTo })
  }

  async function finalizeSignUp() {
    const finalized = await signUp.finalize()
    if (finalized.error !== null) {
      failWithClerkError(finalized.error)
      return
    }
    void navigate({ href: redirectTo })
  }

  async function runLogin() {
    const attempt = await signIn.password({
      identifier: state.values.identifier.trim(),
      password: state.values.password,
    })
    if (attempt.error !== null) {
      failWithClerkError(attempt.error)
      return
    }
    if (signIn.status !== "complete") {
      dispatch({
        type: "submit-failed",
        message: ADDITIONAL_VERIFICATION_MESSAGE,
      })
      return
    }
    await finalizeSignIn()
  }

  async function runRegister() {
    const created = await signUp.password({
      emailAddress: state.values.email.trim(),
      username: state.values.username.trim(),
      password: state.values.password,
    })
    if (created.error !== null) {
      failWithClerkError(created.error)
      return
    }
    const sent = await signUp.verifications.sendEmailCode()
    if (sent.error !== null) {
      failWithClerkError(sent.error)
      return
    }
    dispatch({ type: "step-changed", step: "verify" })
  }

  async function runVerify() {
    const verified = await signUp.verifications.verifyEmailCode({
      code: state.values.otpCode,
    })
    if (verified.error !== null) {
      failWithClerkError(verified.error)
      return
    }
    if (signUp.status !== "complete") {
      dispatch({ type: "submit-failed", message: INCOMPLETE_ACCOUNT_MESSAGE })
      return
    }
    await finalizeSignUp()
  }

  async function sendResetCodeWithoutRevealingAccount(emailAddress: string) {
    const started = await signIn.create({ identifier: emailAddress })
    if (started.error !== null) return
    await signIn.resetPasswordEmailCode.sendCode()
  }

  async function runForgotEmail() {
    await sendResetCodeWithoutRevealingAccount(state.values.email.trim())
    dispatch({ type: "step-changed", step: "forgot-verify" })
  }

  async function runForgotVerify() {
    const verified = await signIn.resetPasswordEmailCode.verifyCode({
      code: state.values.otpCode,
    })
    if (verified.error !== null) {
      failWithClerkError(verified.error)
      return
    }
    dispatch({ type: "step-changed", step: "forgot-reset" })
  }

  async function runForgotReset() {
    const reset = await signIn.resetPasswordEmailCode.submitPassword({
      password: state.values.newPassword,
    })
    if (reset.error !== null) {
      failWithClerkError(reset.error)
      return
    }
    if (signIn.status !== "complete") {
      dispatch({
        type: "submit-failed",
        message: ADDITIONAL_VERIFICATION_MESSAGE,
      })
      return
    }
    await finalizeSignIn()
  }

  async function runCompleteOauth() {
    const updated = await signUp.update({
      username: state.values.username.trim(),
    })
    if (updated.error !== null) {
      failWithClerkError(updated.error)
      return
    }
    if (signUp.status === "complete") {
      await finalizeSignUp()
      return
    }
    if (signUp.unverifiedFields.includes("email_address")) {
      const sent = await signUp.verifications.sendEmailCode()
      if (sent.error !== null) {
        failWithClerkError(sent.error)
        return
      }
      dispatch({ type: "step-changed", step: "verify" })
      return
    }
    dispatch({ type: "submit-failed", message: INCOMPLETE_ACCOUNT_MESSAGE })
  }

  const stepRunners: Record<LoginStep, () => Promise<void>> = {
    login: runLogin,
    register: runRegister,
    verify: runVerify,
    "forgot-email": runForgotEmail,
    "forgot-verify": runForgotVerify,
    "forgot-reset": runForgotReset,
    "complete-oauth": runCompleteOauth,
  }

  function submit() {
    const fieldErrors = validateLoginStep(state)
    dispatch({ type: "submit-attempted", fieldErrors })
    if (Object.keys(fieldErrors).length > 0) return
    void stepRunners[state.step]()
  }

  async function startGoogleSignIn() {
    const callbackUrl = new URL("/sso-callback", window.location.origin)
    callbackUrl.searchParams.set("redirect", redirectTo)
    const started = await signIn.sso({
      strategy: "oauth_google",
      redirectUrl: callbackUrl.toString(),
      redirectCallbackUrl: callbackUrl.toString(),
    })
    if (started.error !== null) {
      dispatch({ type: "google-failed", message: GOOGLE_FAILURE_MESSAGE })
    }
  }

  function signInWithGoogle() {
    dispatch({ type: "google-started" })
    void startGoogleSignIn()
  }

  function setField(field: LoginField, value: string) {
    dispatch({ type: "field-changed", field, value })
  }

  function selectStep(step: LoginStep) {
    dispatch({ type: "step-changed", step })
  }

  function fieldError(field: LoginField): string | undefined {
    return (
      state.fieldErrors[field] ??
      clerkFieldMessage(
        field,
        state.step,
        signInErrors.fields,
        signUpErrors.fields
      )
    )
  }

  return {
    step: state.step,
    values: state.values,
    generalError: state.generalError,
    googlePending: state.googlePending,
    pending,
    fieldError,
    setField,
    selectStep,
    submit,
    signInWithGoogle,
  }
}
