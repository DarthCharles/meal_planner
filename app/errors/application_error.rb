# A failure the API reports as `{"error": {"code", "fields"?, "details"?}}`.
# `kind` decides the HTTP status; clients word every message from `code` and
# the field codes, so no error carries display text.
class ApplicationError < StandardError
  STATUSES = {
    unauthenticated: :unauthorized,
    forbidden: :forbidden,
    not_found: :not_found,
    conflict: :conflict,
    invalid: :unprocessable_content,
    unavailable: :service_unavailable
  }.freeze

  attr_reader :code, :kind, :fields, :details

  def initialize(code, kind:, fields: nil, details: nil)
    raise ArgumentError, "unknown error kind: #{kind.inspect}" unless STATUSES.key?(kind)

    @code = code.to_s
    @kind = kind
    @fields = fields
    @details = details.presence
    super(@code)
  end

  def self.unauthenticated(code) = new(code, kind: :unauthenticated)
  def self.forbidden(code) = new(code, kind: :forbidden)
  def self.not_found(code, **details) = new(code, kind: :not_found, details: details)
  def self.conflict(code, **details) = new(code, kind: :conflict, details: details)
  def self.invalid(code, **details) = new(code, kind: :invalid, details: details)
  def self.unavailable(code, **details) = new(code, kind: :unavailable, details: details)

  # `fields` maps a field key, such as `name` or `ingredients[2].unit`, to a
  # list of `{code, ...details}`.
  def self.validation_failed(fields) = new(:validation_failed, kind: :invalid, fields: fields)

  # One request field that fails before any record is built.
  def self.invalid_field(field, code, **details) = validation_failed(field.to_s => [{ code: code.to_s, **details }])

  # Field errors of an ActiveModel::Errors, keyed and coded as `fields`. The
  # rejected `value` is left out: the client sent it.
  def self.from_errors(errors)
    fields = errors.details.to_h do |attribute, entries|
      [attribute.to_s, entries.map { |entry| field_entry(entry) }]
    end
    validation_failed(fields)
  end

  def self.field_entry(entry)
    details = entry.except(:error, :value).transform_values do |value|
      value.is_a?(Range) ? { min: value.begin, max: value.end } : value
    end
    { code: entry.fetch(:error).to_s, **details }
  end
  private_class_method :field_entry

  def status = STATUSES.fetch(kind)
end
