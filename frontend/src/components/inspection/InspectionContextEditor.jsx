import { foodAnswerUpdate, foodQuestions } from '../../services/foodContext';

const fields = [
  ["product_origin","Officer-provided Product Origin Classification",[["DOMESTIC","Domestic Product"],["IMPORTED","Imported Product"],["UNKNOWN","Not Specified (Unknown)"]]],
  ["regulatory_product_class","Regulatory Category",[["FOOD","Food Product"],["NON_FOOD","Non-Food Product"],["UNKNOWN","Not Specified (Unknown)"]]],
  ["date_regulatory_regime","Date Regulatory Regime",[["GENERAL","General"],["FOOD","Food"],["CERTIFIED_SEED","Certified Seed"],["COSMETIC","Cosmetic"],["UNKNOWN","Not Specified (Unknown)"]]],
  ["date_package_exemption","Date Exemption Context",[["NONE","None"],["BIDI_OR_INCENSE","Bidi or Incense"],["PSU_DOMESTIC_LPG_14_2_OR_5KG","PSU Domestic LPG (14.2kg or 5kg)"],["UNKNOWN","Not Specified (Unknown)"]]],
  ["is_electronic","Is Electronic",[["ELECTRONIC","Electronic"],["NON_ELECTRONIC","Non-Electronic"],["UNKNOWN","Not Specified (Unknown)"]]],
  ["package_structure","Package Structure",[["SINGLE","Single Package"],["COMBINATION","Combination Package"],["GROUP","Group Package"],["MULTI_PIECE","Multi-Piece Package"],["UNKNOWN","Not Specified (Unknown)"]]],
  ["alcohol_context","Alcohol Context",[["ALCOHOLIC","Alcoholic"],["NON_ALCOHOLIC","Non-Alcoholic"],["UNKNOWN","Not Specified (Unknown)"]]],
];

export default function InspectionContextEditor({ session, saving, onChange }) {
  const style = 'mt-1 min-h-11 w-full min-w-0 rounded border bg-white px-2 text-base dark:bg-slate-800 sm:text-sm';
  return (
    <fieldset disabled={saving} aria-busy={saving} className="mt-3 grid min-w-0 gap-3 rounded-lg border bg-slate-50 p-3 text-sm dark:bg-slate-900 sm:grid-cols-2">
      <legend className="sr-only">Officer-provided context</legend>
      {fields.map(([key, label, options]) => (
        <label key={key} className="min-w-0">{label}
          <select className={style} value={session[key] || 'UNKNOWN'} onChange={e => onChange({ [key]: e.target.value })}>
            {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
          </select>
        </label>
      ))}
      {session.regulatory_product_class === 'FOOD' && (
        <fieldset className="col-span-full grid min-w-0 gap-3 border-t pt-3">
          <legend className="font-semibold">Food label context</legend>
          <p>Confirm exemptions only after checking the applicable provision. Leave uncertain answers unknown for review.</p>
          {foodQuestions.map(([key, label]) => (
            <label key={key} className="min-w-0">{label}
              <select className={style} value={String(session.food_context?.[key] ?? '')}
                onChange={e => onChange(foodAnswerUpdate(key, e.target.value))}>
                <option value="">Unknown — review</option>
                <option value="true">Yes</option>
                <option value="false">No</option>
              </select>
            </label>
          ))}
        </fieldset>
      )}
    </fieldset>
  );
}
