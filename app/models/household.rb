# The boundary for a household's recipes, menus, settings, and members.
class Household < ApplicationRecord
  has_many :memberships
  has_many :meals
  # The household's additions to the shared list.
  has_many :ingredients
  has_many :household_ingredients
  has_many :menus
  has_one :setting, class_name: "HouseholdSetting", inverse_of: :household

  scope :active, -> { where(deleted_at: nil) }

  normalizes :name, with: ->(name) { name.strip }
  validates :name, presence: true

  after_create { create_setting! }

  # The household's saved answer about the ingredient, or an unsaved empty one.
  # Reads all answers at once, so asking about many ingredients adds no queries.
  # The empty one is not in household_ingredients, so saving the household never
  # saves it; save it with save_buying!.
  def buying_for(ingredient)
    household_ingredients.find { |answer| answer.ingredient_id == ingredient.id } ||
      HouseholdIngredient.new(household_id: id, ingredient: ingredient)
  end

  # Saves an answer from buying_for, so that later calls on this household
  # return it.
  def save_buying!(answer)
    answer.save!
    household_ingredients.reset
  end

  # Serialize writes for this household while allowing foreign-key checks.
  # Reloading under the lock also clears associations cached before the write.
  def with_write_lock
    self.class.transaction(requires_new: true) do |transaction|
      reload(lock: "FOR NO KEY UPDATE")
      yield transaction
    end
  end
end
