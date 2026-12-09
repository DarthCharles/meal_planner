class ApplicationController < ActionController::API
  include RequestParams

  rescue_from ActiveRecord::StatementInvalid, with: :render_database_error
  rescue_from ActiveRecord::RecordNotFound, with: :render_record_not_found
  rescue_from ActiveRecord::RecordInvalid, with: :render_record_invalid
  rescue_from ApplicationError, with: :render_error

  private

  def render_error(error)
    render json: { error: ApplicationErrorSerializer.call(error) }, status: error.status
  end

  def render_record_invalid(error)
    render_error(ApplicationError.from_errors(error.record.errors))
  end

  # The model's code, as find_uuid! raises it: `menu_not_found` for Menu.
  def render_record_not_found(error)
    model = error.model.to_s.safe_constantize
    render_error(ApplicationError.not_found(model.respond_to?(:not_found_code) ? model.not_found_code : "record_not_found"))
  end

  # SQLite reports a lock held past its busy timeout as StatementTimeout; other
  # statement errors are bugs and propagate.
  def render_database_error(error)
    raise error unless error.is_a?(ActiveRecord::StatementTimeout) || error.cause.is_a?(SQLite3::BusyException)

    render_error(ApplicationError.unavailable(:database_busy))
  end
end
