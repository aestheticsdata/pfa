"use client";

import { useAuth } from "@auth/context/AuthContext";
import { CATEGORY_FALLBACK } from "@components/categories/helpers/categoryColors";
import { makeExceptionalSchema } from "@components/exceptionals/schema";
import useExceptionals from "@components/exceptionals/services/useExceptionals";
import { comboboxTriggerClass } from "@components/shared/comboboxTriggerClass";
import { FieldShell } from "@components/shared/FieldShell";
import { TextInput } from "@components/shared/TextInput";
import { Button } from "@components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@components/ui/command";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@components/ui/popover";
import { zodResolver } from "@hookform/resolvers/zod";
import useTranslations from "@i18n/useTranslations";
import evaluateAmountExpression from "@lib/amountExpression";
import { describedByError, fieldLabelId } from "@lib/fieldIds";
import { FIELD_LIMITS } from "@src/schemas/fieldLimits";
import { format } from "date-fns";
import { Check, ChevronsUpDown } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";

import type { ExceptionalForm } from "@components/exceptionals/schema";
import type { ExceptionalItem } from "@src/schemas/exceptionals";

interface CategoryOption {
  name: string;
  color: string;
}

interface ExceptionalModalProps {
  closeModal: () => void;
  item: ExceptionalItem | null;
  existingCategories: CategoryOption[];
}

const FALLBACK_COLOR = CATEGORY_FALLBACK;

// Ids the fields' screen-reader wiring points at (PFA-325). The inputs carry no
// `aria-invalid`: the shadcn Input paints a red border off it, a visible change
// this modal never had; `aria-describedby` alone has the error read on focus.
const DATE_AMOUNT_ERROR_ID = "exceptional-date-amount-error";
const CATEGORY_TRIGGER_ID = "exceptional-category";

const getRandomHexColor = () => {
  const r = Math.floor(Math.random() * 255)
    .toString(16)
    .padStart(2, "0");
  const g = Math.floor(Math.random() * 255)
    .toString(16)
    .padStart(2, "0");
  const b = Math.floor(Math.random() * 255)
    .toString(16)
    .padStart(2, "0");
  return `#${r}${g}${b}`;
};

const ExceptionalModal = ({ closeModal: closeModalProp, item, existingCategories }: ExceptionalModalProps) => {
  const exceptionals = useTranslations("exceptionals");
  const common = useTranslations("common");
  const { modal, actions } = exceptionals;
  const formSchema = makeExceptionalSchema(modal.errors, common.validation);
  const [open, setOpen] = useState(true);
  const closeModal = () => {
    setOpen(false);
    setTimeout(closeModalProp, 200);
  };

  const { user } = useAuth();
  const { createExceptional, updateExceptional } = useExceptionals();
  const isEditing = !!item;

  const initialCategory: CategoryOption | null = item?.categoryName
    ? { name: item.categoryName, color: item.categoryColor ?? FALLBACK_COLOR }
    : null;

  const [selectedCategory, setSelectedCategory] = useState<CategoryOption | null>(initialCategory);
  const [comboboxOpen, setComboboxOpen] = useState(false);
  const [comboboxQuery, setComboboxQuery] = useState("");

  const initialDateStr = item?.date ? item.date.slice(0, 10) : format(new Date(), "yyyy-MM-dd");

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting, isValid },
  } = useForm<ExceptionalForm>({
    resolver: zodResolver(formSchema),
    mode: "onChange",
    defaultValues: {
      label: item?.label ?? "",
      amount: item?.amount?.toString() ?? "",
      date: initialDateStr,
      description: item?.description ?? "",
    },
  });

  const exactMatch = existingCategories.find((c) => c.name.toLowerCase() === comboboxQuery.trim().toLowerCase());

  const onSubmit = (values: ExceptionalForm) => {
    if (!user) return;

    const amountEvaluated = evaluateAmountExpression(values.amount);
    if (amountEvaluated === null) {
      return;
    }

    const payload = {
      id: item?.ID,
      date: values.date,
      label: values.label,
      description: values.description || null,
      amount: amountEvaluated,
      currency: user.baseCurrency,
      categoryName: selectedCategory?.name ?? null,
      categoryColor: selectedCategory?.color ?? null,
    };

    if (isEditing) {
      updateExceptional.mutate(payload);
    } else {
      createExceptional.mutate(payload);
    }

    closeModal();
  };

  const onCreateCategory = (name: string) => {
    setSelectedCategory({ name, color: getRandomHexColor() });
    setComboboxOpen(false);
    setComboboxQuery("");
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(isOpen) => !isOpen && closeModal()}
    >
      <DialogContent className="gap-0 overflow-hidden border-line bg-surface-elev p-0 sm:max-w-[440px]">
        <DialogHeader className="flex-row items-center justify-between space-y-0 border-b border-line-soft px-5.5 py-4.5 text-left">
          <DialogTitle className="pr-8 text-base font-semibold tracking-snug text-ink">
            {isEditing ? modal.editTitle : modal.createTitle}
          </DialogTitle>
        </DialogHeader>

        <form
          onSubmit={handleSubmit(onSubmit)}
          className="flex flex-col gap-4.5 px-5.5 py-5.5"
        >
          <div className="grid grid-cols-2 gap-3.5">
            <FieldShell
              label={modal.fields.date}
              htmlFor="exceptional-date"
            >
              <TextInput
                id="exceptional-date"
                type="date"
                className="num [color-scheme:dark]"
                aria-describedby={errors.date ? DATE_AMOUNT_ERROR_ID : undefined}
                {...register("date")}
              />
            </FieldShell>
            <FieldShell
              label={modal.fields.amount}
              htmlFor="exceptional-amount"
            >
              <TextInput
                id="exceptional-amount"
                inputMode="decimal"
                placeholder="0,00"
                className="num"
                aria-describedby={errors.amount ? DATE_AMOUNT_ERROR_ID : undefined}
                {...register("amount")}
              />
            </FieldShell>
          </div>
          {/* Date and amount share a 2-column grid row, so their error line sits
              below the row rather than inside either FieldShell — otherwise the
              two columns stop lining up (same pattern as COS-164). */}
          {(errors.date || errors.amount) && (
            <p
              id={DATE_AMOUNT_ERROR_ID}
              className="-mt-3 text-xs text-neg"
            >
              {errors.date?.message ?? errors.amount?.message}
            </p>
          )}

          <FieldShell
            label={modal.fields.label}
            htmlFor="exceptional-label"
            error={errors.label?.message}
          >
            <TextInput
              id="exceptional-label"
              placeholder={modal.fields.labelPlaceholder}
              aria-describedby={describedByError("exceptional-label", errors.label?.message)}
              {...register("label")}
            />
          </FieldShell>

          <FieldShell
            label={
              <>
                {modal.fields.description} <span className="text-ink-4">{modal.fields.optional}</span>
              </>
            }
            htmlFor="exceptional-description"
            error={errors.description?.message}
          >
            <TextInput
              id="exceptional-description"
              placeholder={modal.fields.descriptionPlaceholder}
              aria-describedby={describedByError("exceptional-description", errors.description?.message)}
              {...register("description")}
            />
          </FieldShell>

          <FieldShell
            label={modal.fields.category}
            labelId={fieldLabelId(CATEGORY_TRIGGER_ID)}
          >
            <Popover
              open={comboboxOpen}
              onOpenChange={setComboboxOpen}
              modal
            >
              <PopoverTrigger asChild>
                <button
                  id={CATEGORY_TRIGGER_ID}
                  type="button"
                  role="combobox"
                  aria-labelledby={`${fieldLabelId(CATEGORY_TRIGGER_ID)} ${CATEGORY_TRIGGER_ID}`}
                  aria-expanded={comboboxOpen}
                  className={comboboxTriggerClass(comboboxOpen)}
                >
                  {selectedCategory ? (
                    <>
                      <span
                        className="size-2.5 shrink-0 rounded-xs"
                        style={{ backgroundColor: selectedCategory.color }}
                      />
                      <span className="capitalize">{selectedCategory.name}</span>
                    </>
                  ) : (
                    <span className="text-ink-4">{modal.category.nonePlaceholder}</span>
                  )}
                  <ChevronsUpDown className="ml-auto size-4 shrink-0 text-ink-4" />
                </button>
              </PopoverTrigger>
              <PopoverContent
                className="w-[--radix-popover-trigger-width] border-line bg-surface-elev p-0"
                align="start"
              >
                <Command className="bg-transparent">
                  <CommandInput
                    aria-label={modal.category.searchPlaceholder}
                    placeholder={modal.category.searchPlaceholder}
                    value={comboboxQuery}
                    onValueChange={setComboboxQuery}
                    // The typed name is committed as-is, and this combobox has no
                    // error slot — so the bound is enforced at the keystroke
                    // rather than reported after the fact (COS-180).
                    maxLength={FIELD_LIMITS.exceptionalCategoryName}
                    className="text-ink"
                  />
                  <CommandList>
                    <CommandEmpty>
                      {comboboxQuery.trim() ? (
                        <button
                          type="button"
                          className="px-3 py-1 text-xs text-accent-strong hover:brightness-110"
                          onClick={() => onCreateCategory(comboboxQuery.trim())}
                        >
                          {modal.category.create(comboboxQuery.trim())}
                        </button>
                      ) : (
                        modal.category.empty
                      )}
                    </CommandEmpty>
                    <CommandGroup>
                      {selectedCategory && (
                        <CommandItem
                          value="__none"
                          onSelect={() => {
                            setSelectedCategory(null);
                            setComboboxOpen(false);
                          }}
                        >
                          <span className="text-ink-4">{modal.category.noneItem}</span>
                        </CommandItem>
                      )}
                      {existingCategories.map((cat) => (
                        <CommandItem
                          key={cat.name}
                          value={cat.name}
                          onSelect={() => {
                            setSelectedCategory(cat);
                            setComboboxOpen(false);
                          }}
                        >
                          <span
                            className="mr-1 size-2.5 rounded-xs"
                            style={{ backgroundColor: cat.color }}
                          />
                          <span className="flex-1 capitalize">{cat.name}</span>
                          {selectedCategory?.name === cat.name && <Check className="size-4 text-accent-strong" />}
                        </CommandItem>
                      ))}
                      {comboboxQuery.trim() && !exactMatch && (
                        <CommandItem
                          value={`__create-${comboboxQuery.trim()}`}
                          onSelect={() => onCreateCategory(comboboxQuery.trim())}
                        >
                          <span className="text-accent-strong">{modal.category.create(comboboxQuery.trim())}</span>
                        </CommandItem>
                      )}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
          </FieldShell>

          <DialogFooter className="gap-2.5 border-t border-line-soft pt-4 sm:gap-2.5">
            <Button
              type="button"
              variant="muted"
              onClick={closeModal}
            >
              {actions.cancel}
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={isSubmitting || !isValid}
            >
              {isEditing ? actions.save : actions.add}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default ExceptionalModal;
