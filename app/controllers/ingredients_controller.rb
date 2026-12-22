class IngredientsController < ApplicationController
  def index
    entries = IngredientsQuery.new.call(household: current_household)
    render json: { data: entries.map { |entry| IngredientSerializer.call(entry) } }
  end

  def create
    render_entry IngredientService.new.create(household: current_household, attributes: addition_params), :created
  end

  def update
    render_entry IngredientService.new.update(household: current_household, id: params[:id], attributes: addition_params)
  end

  def destroy
    IngredientService.new.destroy(household: current_household, id: params[:id])
    head :no_content
  end

  def buying
    render_entry IngredientBuyingService.new.call(household: current_household, id: params[:id], attributes: buying_params)
  end

  private

  def addition_params = sent_params(AdditionForm::FIELDS)

  def buying_params = sent_params(BuyingForm::FIELDS)

  # The fields the request has, with their values as sent: the forms check
  # their types.
  def sent_params(fields) = fields.select { |field| params.key?(field) }.index_with { |field| params[field] }

  def render_entry(entry, status = :ok)
    render json: { data: IngredientSerializer.call(entry) }, status: status
  end
end
