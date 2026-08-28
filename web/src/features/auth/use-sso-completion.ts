import { useClerk, useSignIn, useSignUp } from "@clerk/react"
import type { SetActiveNavigate } from "@clerk/react/types"
import { useNavigate } from "@tanstack/react-router"
import { useEffect, useRef } from "react"

import { authRedirectTarget } from "@web/features/auth/redirect"

export function useSsoCompletion(requestedRedirect: string | undefined): void {
  const clerk = useClerk()
  const { signIn } = useSignIn()
  const { signUp } = useSignUp()
  const navigate = useNavigate()
  const hasStarted = useRef(false)
  const destination = authRedirectTarget(requestedRedirect)

  useEffect(() => {
    if (!clerk.loaded || hasStarted.current) return
    hasStarted.current = true

    const goToDestination: SetActiveNavigate = ({ session, decorateUrl }) => {
      if (session.currentTask) return
      window.location.assign(decorateUrl(destination))
    }

    const goToLogin = () =>
      navigate({
        to: "/login",
        search:
          requestedRedirect === undefined
            ? {}
            : { redirect: requestedRedirect },
      })

    const completeSso = async () => {
      const initialSignInStatus = signIn.status

      if (initialSignInStatus === "complete") {
        await signIn.finalize({ navigate: goToDestination })
        return
      }

      if (signUp.isTransferable) {
        await signIn.create({ transfer: true })
        if (signIn.status === "complete") {
          await signIn.finalize({ navigate: goToDestination })
          return
        }
        await goToLogin()
        return
      }

      if (
        initialSignInStatus === "needs_first_factor" &&
        signIn.supportedFirstFactors.some(
          (factor) => factor.strategy !== "enterprise_sso"
        )
      ) {
        await goToLogin()
        return
      }

      if (signIn.isTransferable) {
        await signUp.create({ transfer: true })
        if (signUp.status === "complete") {
          await signUp.finalize({ navigate: goToDestination })
          return
        }
        await goToLogin()
        return
      }

      if (signUp.status === "complete") {
        await signUp.finalize({ navigate: goToDestination })
        return
      }

      if (
        initialSignInStatus === "needs_second_factor" ||
        initialSignInStatus === "needs_new_password"
      ) {
        await goToLogin()
        return
      }

      const existingSessionId =
        signIn.existingSession?.sessionId ?? signUp.existingSession?.sessionId
      if (existingSessionId !== undefined) {
        await clerk.setActive({
          session: existingSessionId,
          navigate: goToDestination,
        })
        return
      }

      await goToLogin()
    }

    void completeSso()
  }, [clerk, signIn, signUp, navigate, destination, requestedRedirect])
}
