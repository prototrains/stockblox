import { useClerk, useReverification } from "@clerk/react"
import type { UserResource } from "@clerk/react/types"
import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"

import { API_URL, client } from "@web/lib/api/client"
import { unwrap } from "@web/lib/api/errors"
import { queryKeys } from "@web/lib/query-keys"

const AVATAR_VERSION_UNSET = 0

interface PasswordChangeInput {
  currentPassword: string
  newPassword: string
}

interface EmailVerificationInput {
  emailAddressId: string
  code: string
}

function avatarVersionQuery() {
  return queryOptions({
    queryKey: queryKeys.me.avatarVersion,
    queryFn: () => AVATAR_VERSION_UNSET,
    initialData: AVATAR_VERSION_UNSET,
    staleTime: Infinity,
  })
}

function requireEmailAddress(user: UserResource, emailAddressId: string) {
  const target = user.emailAddresses.find(
    (entry) => entry.id === emailAddressId
  )
  if (target === undefined) {
    throw new Error("That email address is no longer available.")
  }
  return target
}

export function useAvatarImageUrl(userId: string): string {
  const { data: version } = useQuery(avatarVersionQuery())
  const source = `${API_URL}/api/avatars/${userId}`
  return version === AVATAR_VERSION_UNSET ? source : `${source}?v=${version}`
}

export function useUploadAvatar() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (avatar: File) => unwrap(client.api.me.avatar.post({ avatar })),
    onSuccess: ({ updatedAt }) => {
      queryClient.setQueryData(avatarVersionQuery().queryKey, updatedAt)
    },
  })
}

export function useUpdateUsername(user: UserResource) {
  const updateUsername = useReverification((username: string) =>
    user.update({ username })
  )
  return useMutation<void, Error, string>({
    mutationFn: async (username: string) => {
      await updateUsername(username)
    },
  })
}

export function useUpdatePassword(user: UserResource) {
  return useMutation<void, Error, PasswordChangeInput>({
    mutationFn: async ({
      currentPassword,
      newPassword,
    }: PasswordChangeInput) => {
      await user.updatePassword({
        ...(user.passwordEnabled && { currentPassword }),
        newPassword,
      })
    },
  })
}

export function useAddEmailAddress(user: UserResource) {
  return useMutation<string, Error, string>({
    mutationFn: async (emailAddress: string) => {
      const created = await user.createEmailAddress({ email: emailAddress })
      await created.prepareVerification({ strategy: "email_code" })
      return created.id
    },
  })
}

export function useVerifyEmailAddress(user: UserResource) {
  return useMutation<void, Error, EmailVerificationInput>({
    mutationFn: async ({ emailAddressId, code }: EmailVerificationInput) => {
      await requireEmailAddress(user, emailAddressId).attemptVerification({
        code,
      })
    },
  })
}

export function useSetPrimaryEmailAddress(user: UserResource) {
  return useMutation<void, Error, string>({
    mutationFn: async (emailAddressId: string) => {
      await user.update({ primaryEmailAddressId: emailAddressId })
    },
  })
}

export function useRemoveEmailAddress(user: UserResource) {
  return useMutation<void, Error, string>({
    mutationFn: async (emailAddressId: string) => {
      await requireEmailAddress(user, emailAddressId).destroy()
    },
  })
}

export function useSignOut() {
  const clerk = useClerk()
  return useMutation<void, Error>({ mutationFn: () => clerk.signOut() })
}
