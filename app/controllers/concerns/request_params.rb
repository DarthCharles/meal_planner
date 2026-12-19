# Typed readers for request values, the one place controllers check JSON types.
# Readers that return a value hand it to model validation, which reports the
# field code; readers ending in `!` raise ApplicationError `validation_failed`
# themselves. Call a reader only for a key the request has when an omitted
# field must keep its saved value.
module RequestParams
  DATE_FORMAT = /\A[0-9]{4}-[0-9]{2}-[0-9]{2}\z/

  private

  # PostgreSQL text can't hold a null character, so `invalid` is reported on
  # the field that has one, such as `ingredients[2].note`.
  def reject_null_characters!(value = request.request_parameters, field = nil)
    case value
    when Hash then value.each { |key, entry| reject_null_characters!(entry, [field, key].compact.join(".")) }
    when Array then value.each_with_index { |entry, index| reject_null_characters!(entry, "#{field}[#{index}]") }
    when String then raise ApplicationError.invalid_field(field, :invalid) if value.include?("\0")
    end
  end

  # An integer, or a string for validation to parse ("4"); anything else is nil,
  # which validation rejects as not a number.
  def integer_param(key)
    value = params[key]
    value.is_a?(Integer) || value.is_a?(String) ? value : nil
  end

  # An array, as sent; nil for anything else. The caller checks its entries.
  def array_param(key)
    value = params[key]
    value.is_a?(Array) ? value : nil
  end

  # An array of objects, each sliced to `fields` (keys the object lacks are
  # left out); nil unless every entry is an object.
  def objects_param(key, fields)
    rows = params[key]
    return unless rows.is_a?(Array) && rows.all? { |row| row.is_a?(ActionController::Parameters) }

    rows.map { |row| fields.each_with_object({}) { |field, values| values[field] = row[field] if row.key?(field) } }
  end

  # An object sliced to `fields`; `fields.<key>: invalid` unless it is one.
  def object_param!(key, fields)
    value = params[key]
    raise ApplicationError.invalid_field(key, :invalid) unless value.is_a?(ActionController::Parameters)

    fields.each_with_object({}) { |field, values| values[field] = value[field] if value.key?(field) }
  end

  # A JSON true or false; anything else is nil, which validation rejects as
  # `inclusion`.
  def boolean_param(key)
    value = params[key]
    value == true || value == false ? value : nil
  end

  # A JSON true or false; `fields.<key>: inclusion` otherwise.
  def boolean_param!(key)
    value = params[key]
    raise ApplicationError.invalid_field(key, :inclusion) unless value == true || value == false

    value
  end

  # A string as sent; nil for other types so validation can report a field error.
  def string_param(key)
    value = params[key]
    value if value.is_a?(String)
  end

  # A nonblank string; `fields.<key>: blank` otherwise.
  def string_param!(key)
    string_param(key).presence || raise(ApplicationError.invalid_field(key, :blank))
  end

  # A `YYYY-MM-DD` calendar date; `fields.<key>: invalid` otherwise.
  def date_param!(key)
    value = params[key]
    raise ApplicationError.invalid_field(key, :invalid) unless value.is_a?(String) && value.match?(DATE_FORMAT)

    Date.iso8601(value)
  rescue Date::Error
    raise ApplicationError.invalid_field(key, :invalid)
  end

  # A query-string switch: true only for `true`.
  def flag_param(key)
    value = params[key]
    value == true || value == "true"
  end
end
