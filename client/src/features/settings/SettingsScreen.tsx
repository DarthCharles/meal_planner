import { type ReactNode, type RefObject, useEffect, useRef } from "react";

import { Badge, Button } from "@darthcharles/greda";
import { Plus } from "@darthcharles/greda/icons";
import { useQueryClient } from "@tanstack/react-query";

import type { HouseholdMember } from "@api/types";

import { useMe } from "../../auth/queries";
import { useDialog } from "../../components/dialog/useDialog";
import { useI18n } from "../../i18n";
import { errorMessage } from "../../i18n/apiMessages";
import { queryKeys } from "../../queryKeys";
import { leaveConsequence, ownMemberId } from "./household";
import {
  AccountDeletion,
  RemoveMember,
  RenameHousehold,
  RenewMemberLink,
} from "./HouseholdDialogs";
import { InviteMember } from "./InviteMember";
import { PeopleStepper } from "./PeopleStepper";
import { useHousehold, useSettings } from "./queries";

export function SettingsScreen() {
  const { t } = useI18n();
  const { openDialog } = useDialog();
  const { data: me } = useMe();
  const { data: household, error, isFetching, refetch } = useHousehold();
  const addMember = useRef<HTMLButtonElement>(null);
  const queryClient = useQueryClient();
  const accountRole = me?.household.role;
  const you = me && household ? ownMemberId(me, household.members) : undefined;
  const callerRole = household?.members.find(({ id }) => id === you)?.role;
  const role = callerRole ?? accountRole;
  const owner = role === "owner";

  useEffect(() => {
    if (callerRole && callerRole !== accountRole) {
      void queryClient.invalidateQueries({ queryKey: queryKeys.me, exact: true });
    }
  }, [accountRole, callerRole, queryClient]);

  return (
    <section aria-labelledby="settings-title" className="grid w-full max-w-prose gap-lg pb-xl">
      <header>
        <h2 id="settings-title" className="m-0 text-title">
          {t("settings.title")}
        </h2>
        <p className="mt-2xs mb-0 text-caption text-muted-foreground">{t("settings.caption")}</p>
      </header>

      {!household && !error && <p role="status">{t("settings.loading")}</p>}
      {error && !household && (
        <ReadError error={error} pending={isFetching} retry={() => void refetch()} />
      )}

      {household && role && (
        <>
          <Group id="household-details" title={t("settings.details")}>
            <div className="flex items-center justify-between gap-sm px-md py-sm">
              <div className="min-w-0">
                <p className="m-0 text-caption text-muted-foreground">{t("settings.name")}</p>
                <p className="m-0 text-body font-medium wrap-anywhere">{household.name}</p>
              </div>
              {owner && (
                <Button
                  variant="ghost"
                  className="min-h-11 shrink-0 px-sm text-action"
                  onClick={() =>
                    openDialog({
                      title: t("settings.edit_name"),
                      content: (controls) => (
                        <RenameHousehold name={household.name} {...controls} />
                      ),
                    })
                  }
                >
                  {t("settings.edit")}
                </Button>
              )}
            </div>
            <HouseholdPeople />
          </Group>

          <Group id="household-members" title={t("settings.members")}>
            <ul role="list" className="m-0 list-none p-0" aria-labelledby="household-members">
              {household.members.map((member) => (
                <MemberRow
                  key={member.id}
                  member={member}
                  you={member.id === you}
                  canManage={owner && member.role !== "owner"}
                  addMember={addMember}
                />
              ))}
              {owner && (
                <li className="flex border-t border-secondary px-md py-2xs">
                  <Button
                    ref={addMember}
                    variant="ghost"
                    className="-mx-sm min-h-11 flex-1 justify-start px-sm text-action"
                    onClick={() =>
                      openDialog({
                        title: t("settings.add_member"),
                        content: (controls) => <InviteMember {...controls} />,
                      })
                    }
                  >
                    <Plus aria-hidden="true" />
                    {t("settings.add_member")}
                  </Button>
                </li>
              )}
            </ul>
          </Group>

          <Group id="household-account" title={t("settings.your_account")} destructive>
            <AccountRow consequence={leaveConsequence(role, household.members)} />
          </Group>
        </>
      )}
    </section>
  );
}

function Group({
  id,
  title,
  children,
  destructive = false,
}: {
  id: string;
  title: string;
  children: ReactNode;
  destructive?: boolean;
}) {
  return (
    <section aria-labelledby={id} className="min-w-0">
      <h3 id={id} className="mx-md mt-0 mb-xs text-label text-muted-foreground">
        {title}
      </h3>
      <div
        className={`rounded-[20px] border shadow-sm ${destructive ? "border-destructive/35 bg-destructive/5" : "border-secondary bg-card"}`}
      >
        {children}
      </div>
    </section>
  );
}

function ReadError({
  error,
  pending,
  retry,
}: {
  error: Error;
  pending: boolean;
  retry: () => void;
}) {
  const { t } = useI18n();
  return (
    <div className="grid justify-items-start gap-xs">
      <p role="alert" className="m-0 text-body text-destructive">
        {errorMessage(error)}
      </p>
      <Button variant="outline" className="min-h-11" disabled={pending} onClick={retry}>
        {t("common.try_again")}
      </Button>
    </div>
  );
}

function HouseholdPeople() {
  const { t } = useI18n();
  const { data, error, isFetching, refetch } = useSettings();
  return (
    <>
      {!data && !error && (
        <p
          role="status"
          className="m-0 border-t border-secondary px-md py-sm text-caption text-muted-foreground"
        >
          {t("settings.people_loading")}
        </p>
      )}
      {data && <PeopleStepper savedCount={data.default_people_count} />}
      {!data && error && (
        <div className="border-t border-secondary px-md py-sm">
          <ReadError error={error} pending={isFetching} retry={() => void refetch()} />
        </div>
      )}
    </>
  );
}

function MemberRow({
  member,
  you,
  canManage,
  addMember,
}: {
  member: HouseholdMember;
  you: boolean;
  canManage: boolean;
  addMember: RefObject<HTMLButtonElement>;
}) {
  const { t } = useI18n();
  const { openDialog } = useDialog();
  const name = member.name || member.email || t("settings.unnamed_member");
  const invited = member.status === "invited";
  const role = member.role === "owner" ? "owner" : invited ? "invited" : "member";
  const fills = {
    owner: "bg-foreground text-background",
    member: "surface-tertiary text-secondary",
    invited: "surface-secondary text-secondary",
  };

  return (
    <li
      className={`border-secondary px-md pt-sm not-first:border-t ${canManage ? "pb-2xs" : "pb-sm"}`}
    >
      <div className="flex items-start justify-between gap-xs">
        <div className="min-w-0">
          <p className="m-0 font-heading text-lg leading-tight font-normal wrap-anywhere">{name}</p>
          <div className="flex flex-wrap gap-x-xs">
            {member.email && member.email !== name && (
              <p className="m-0 min-w-0 text-caption wrap-anywhere text-muted-foreground">
                {member.email}
              </p>
            )}
            {you && <p className="m-0 text-caption text-muted-foreground">{t("settings.you")}</p>}
          </div>
        </div>
        <Badge variant={null} className={`shrink-0 rounded-full border-transparent ${fills[role]}`}>
          {t(`settings.roles.${role}`)}
        </Badge>
      </div>
      {canManage && (
        <div className="-mx-sm flex flex-wrap gap-xs">
          {invited && (
            <Button
              variant="ghost"
              className="min-h-11 px-sm text-action"
              aria-label={t("settings.new_link_for", { name })}
              onClick={() =>
                openDialog({
                  title: t("settings.new_link"),
                  fallbackFocus: addMember.current,
                  content: (controls) => (
                    <RenewMemberLink member={member} name={name} {...controls} />
                  ),
                })
              }
            >
              {t("settings.new_link")}
            </Button>
          )}
          <Button
            variant="ghost"
            className="min-h-11 px-sm text-destructive"
            aria-label={t("settings.remove_member_named", { name })}
            onClick={() =>
              openDialog({
                title: t("settings.remove_member"),
                fallbackFocus: addMember.current,
                content: (controls) => <RemoveMember member={member} name={name} {...controls} />,
              })
            }
          >
            {t("settings.remove")}
          </Button>
        </div>
      )}
    </li>
  );
}

function AccountRow({ consequence }: { consequence: ReturnType<typeof leaveConsequence> }) {
  const { t } = useI18n();
  const { openDialog } = useDialog();
  const name =
    consequence.kind === "handoff"
      ? consequence.successor.name || consequence.successor.email || t("settings.unnamed_member")
      : "";
  return (
    <div className="px-md pt-2xs pb-sm">
      <Button
        variant="ghost"
        className="-mx-sm h-auto min-h-11 justify-start px-sm text-left whitespace-normal text-destructive hover:bg-destructive/10 hover:text-destructive focus-visible:bg-destructive/10 focus-visible:ring-destructive"
        onClick={() =>
          openDialog({
            title: t("settings.leave"),
            content: (controls) => (
              <AccountDeletion kind={consequence.kind} name={name} {...controls} />
            ),
          })
        }
      >
        {t("settings.leave")}
      </Button>
      <p className="m-0 text-caption wrap-anywhere text-muted-foreground">
        {t(`settings.leave_caption.${consequence.kind}`, { name })}
      </p>
    </div>
  );
}
