import { useEffect, useRef, useState } from "react";

import { Button, Input } from "@darthcharles/greda";
import { Controller, useForm } from "react-hook-form";
import { Link } from "react-router";

import type { Ingredient, ShoppingCategoryCatalog } from "@api/types";

import { isApiError, refusedMealIds } from "../../api";
import { ActionBar } from "../../components/ActionBar";
import { ResponsiveActions } from "../../components/ResponsiveActions";
import { useI18n } from "../../i18n";
import { errorMessage, fieldErrorMessages } from "../../i18n/apiMessages";
import { ingredientName } from "../../ingredientNames";
import type { IngredientPayload } from "../../types";
import { useIngredients } from "../meals/queries";
import { useEditorDraft } from "../navigation/EditorDraftContext";
import { useDeleteIngredient, useSaveIngredient, useShoppingCategories } from "./queries";
import { SelectField } from "./SelectField";
import { TextField } from "./TextField";

type IngredientFormProps = {
  ingredient?: Ingredient;
  /** What to start a new ingredient's name with. */
  initialName?: string;
  focusCategory?: boolean;
  close: () => void;
  onDeleted: () => void;
  onCreated: (ingredient: Ingredient) => void;
};

/** The name and section of one of the household's own ingredients, and its deletion. */
export function IngredientForm(props: IngredientFormProps) {
  const { t } = useI18n();
  const { data: categories, isPending, error, refetch, isFetching } = useShoppingCategories();
  if (isPending && !error) return <p role="status">{t("shopping_list.loading_categories")}</p>;
  if (!categories)
    return (
      <div>
        <p role="alert">{errorMessage(error)}</p>
        <Button disabled={isFetching} onClick={() => void refetch()}>
          {t("common.try_again")}
        </Button>
      </div>
    );
  return <IngredientFormContent {...props} categories={categories} />;
}

function IngredientFormContent({
  ingredient,
  initialName = "",
  focusCategory,
  close,
  onDeleted,
  onCreated,
  categories,
}: IngredientFormProps & { categories: ShoppingCategoryCatalog[] }) {
  const { t, locale } = useI18n();
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const [saved, setSaved] = useState(false);
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    setFocus,
    formState: { errors, isDirty },
  } = useForm<IngredientPayload>({
    defaultValues: {
      name: ingredient ? ingredientName(ingredient, locale) : initialName,
      shopping_category: ingredient?.shopping_category ?? "uncategorized",
    },
  });
  useEditorDraft(isDirty);
  useEffect(() => {
    if (focusCategory) setFocus("shopping_category");
  }, [focusCategory, setFocus]);
  const {
    mutate: saveIngredient,
    isPending: saving,
    error: saveError,
    reset: resetSave,
  } = useSaveIngredient();
  const {
    mutate: deleteIngredient,
    isPending: deleting,
    error: deleteError,
    reset: resetDelete,
  } = useDeleteIngredient(() => {
    if (mounted.current) onDeleted();
  });
  const busy = saving || deleting;
  const formError =
    saveError && !isApiError(saveError, "validation_failed") ? errorMessage(saveError) : undefined;

  // The name the API refused belongs to another ingredient, which it points to.
  const takenId = isApiError(saveError, "validation_failed")
    ? saveError.fields.name?.find(({ code }) => code === "taken")?.ingredient_id
    : undefined;
  const { data: ingredients } = useIngredients({ enabled: takenId !== undefined });
  const taken = ingredients?.find(({ id }) => id === takenId);
  const nameError = taken
    ? t("ingredients.form.name_taken", { name: ingredientName(taken, locale) })
    : errors.name?.message;

  useEffect(() => {
    if (!saveError) return;
    const messages = fieldErrorMessages(saveError);
    const fields = ["name", "shopping_category"] as const;
    for (const field of fields) {
      const message = messages[field];
      if (message) setError(field, { type: "server", message });
    }
    const first = fields.find((field) => messages[field]);
    // The fields are enabled again when the mutation's error reaches the form.
    if (first) setFocus(first);
  }, [saveError, setError, setFocus]);

  const submit = (values: IngredientPayload) => {
    if (busy) return;
    resetDelete();
    saveIngredient(
      { id: ingredient?.id, values: { ...values, name: values.name.trim() } },
      {
        onSuccess: (entry) => {
          reset({
            name: ingredientName(entry, locale),
            shopping_category: entry.shopping_category,
          });
          setSaved(true);
          if (!ingredient) onCreated(entry);
        },
      },
    );
  };

  // A refused deletion means recipes came to use it after this screen read them.
  const refused = refusedMealIds(deleteError);
  const usedBy = ingredient?.meals.filter(({ id }) => !refused.length || refused.includes(id));

  return (
    <div className={`min-w-0 ${ingredient ? "grid gap-lg" : "flex grow flex-col"}`}>
      <form
        noValidate
        className={`min-w-0 space-y-md ${ingredient ? "" : "flex grow flex-col"}`}
        onSubmit={handleSubmit(submit, () => {
          resetSave();
          resetDelete();
        })}
      >
        <TextField
          label={t("ingredients.form.name")}
          description={ingredient ? t("ingredients.form.rename_ingredient_help") : undefined}
          error={nameError}
        >
          {(describedBy) => (
            <Input
              {...register("name", {
                validate: (value) => !!value.trim() || t("ingredients.form.ingredient_required"),
              })}
              maxLength={120}
              disabled={busy}
              aria-invalid={!!errors.name}
              aria-describedby={describedBy}
              placeholder={t("ingredients.form.ingredient_example")}
            />
          )}
        </TextField>
        <Controller
          name="shopping_category"
          control={control}
          render={({ field, fieldState }) => (
            <SelectField
              label={t("ingredients.form.shopping_category")}
              value={field.value}
              onChange={field.onChange}
              inputRef={field.ref}
              disabled={busy}
              error={fieldState.error?.message}
              options={[...categories]
                .sort((left, right) => left.position - right.position)
                .map(({ code }) => ({
                  value: code,
                  label: t(`reference.shopping_categories.${code}`),
                }))}
            />
          )}
        />
        <ActionBar pageFooter={!ingredient}>
          <ResponsiveActions
            feedback={
              <>
                {formError && (
                  <p
                    role="alert"
                    className="m-0 mr-auto max-w-prose text-caption wrap-anywhere text-destructive"
                  >
                    {formError}
                  </p>
                )}
                {saved && !isDirty && (
                  <p role="status" className="m-0 mr-auto text-caption">
                    {t("ingredients.form.saved")}
                  </p>
                )}
              </>
            }
          >
            {!ingredient && (
              <Button type="button" variant="outline" size="lg" onClick={close}>
                {t("common.cancel")}
              </Button>
            )}
            <Button type="submit" size="lg" loading={saving} disabled={deleting}>
              {saving ? t("common.saving") : t("ingredients.form.save_ingredient")}
            </Button>
          </ResponsiveActions>
        </ActionBar>
      </form>

      {ingredient && (
        <div className="grid justify-items-start gap-xs border-t border-primary pt-md">
          {deleteError && (
            <p role="alert" className="m-0 text-caption text-destructive">
              {errorMessage(deleteError)}
            </p>
          )}
          {!deleteError && ingredient.meals.length === 0 ? (
            <Button
              variant="ghost"
              className="text-destructive"
              disabled={busy}
              onClick={() => {
                resetSave();
                deleteIngredient(ingredient.id);
              }}
            >
              {deleting ? t("ingredients.form.deleting") : t("ingredients.form.delete_ingredient")}
            </Button>
          ) : (
            <>
              {!deleteError && (
                <p className="m-0 text-caption text-muted-foreground">
                  {t("ingredients.form.delete_in_use")}
                </p>
              )}
              <ul className="m-0 list-none p-0">
                {usedBy?.map(({ id, name }) => (
                  <li key={id}>
                    <Button asChild variant="link" className="h-auto whitespace-normal">
                      <Link
                        to={{
                          pathname: "/ingredients",
                          search: new URLSearchParams({
                            ingredient: ingredient.id,
                            meal: id,
                            previewName: name,
                          }).toString(),
                        }}
                      >
                        {name}
                      </Link>
                    </Button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </div>
  );
}
