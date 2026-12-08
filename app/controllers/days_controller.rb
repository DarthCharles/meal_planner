class DaysController < ApplicationController
  def create
    permitted = params.permit(:weekday_id, :menu_id, meal_ids: [])
    meal_ids = Array(permitted[:meal_ids]).reject(&:blank?)

    @day = Day.new(permitted.except(:meal_ids))
    @day.schedule_meals(Meal.where(id: meal_ids).includes(:meal_types).order(:id)) if meal_ids.any?

    if @day.valid?
      @day.save!
      render json: { data: @day }, status: :ok
    else
      render json: { errors: @day.errors }, status: :unprocessable_content
    end
  end
end
