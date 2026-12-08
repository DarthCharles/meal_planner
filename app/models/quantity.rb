# Recipe quantities are exact rationals. Parses what the API accepts and formats
# the canonical text it returns.
module Quantity
  MAXIMUM = 1_000_000
  MAX_DENOMINATOR = 1000
  MAX_DECIMALS = 6
  GLYPHS = {
    "¼" => "1/4", "½" => "1/2", "¾" => "3/4", "⅓" => "1/3", "⅔" => "2/3",
    "⅕" => "1/5", "⅖" => "2/5", "⅗" => "3/5", "⅘" => "4/5", "⅙" => "1/6", "⅚" => "5/6",
    "⅛" => "1/8", "⅜" => "3/8", "⅝" => "5/8", "⅞" => "7/8"
  }.freeze
  DECIMAL = /\A(?:\d+(?:\.\d{1,#{MAX_DECIMALS}})?|\.\d{1,#{MAX_DECIMALS}})\z/
  FRACTION = %r{\A(?:(\d+)\s+)?(\d+)/(\d+)\z}
  # Import tolerance for decimals stored with six places (0.333333 → 1/3).
  SNAP_TOLERANCE = Rational(1, 2000)

  # Integers, decimals up to six places, "a/b", "w a/b", and the glyphs ¼–⅞ alone
  # or after a whole number. Returns a positive Rational within the bound, or nil.
  def self.parse(value)
    text = case value
    when Integer then value.to_s
    when Float then value.finite? ? value.to_s.delete_suffix(".0") : nil
    when BigDecimal then value.to_s("F").delete_suffix(".0")
    when String then value.strip
    end
    return if text.nil? || text.length > 32

    if (glyph = GLYPHS.keys.find { |symbol| text.end_with?(symbol) })
      whole = text.delete_suffix(glyph).strip
      text = whole.empty? ? GLYPHS[glyph] : "#{whole} #{GLYPHS[glyph]}"
    end
    quantity = if text.match?(DECIMAL)
      Rational(text)
    elsif (match = FRACTION.match(text))
      whole, numerator, denominator = match.captures
      denominator = Integer(denominator, 10)
      return unless denominator.between?(1, MAX_DENOMINATOR)

      Integer(whole || "0", 10) + Rational(Integer(numerator, 10), denominator)
    end
    quantity if quantity && within_bounds?(quantity)
  end

  def self.within_bounds?(quantity) = quantity.positive? && quantity <= MAXIMUM

  # "2" for whole numbers, "0.125" when the denominator divides 10⁶, else "1/3".
  def self.format(quantity)
    quantity = quantity.to_r
    return quantity.to_i.to_s if quantity.denominator == 1
    return "#{quantity.numerator}/#{quantity.denominator}" unless (10**MAX_DECIMALS % quantity.denominator).zero?

    decimal(quantity).to_s("F")
  end

  # The simplest fraction within SNAP_TOLERANCE of a stored decimal, or the
  # decimal itself when snapping would leave a nonpositive value.
  def self.from_decimal(text)
    exact = Rational(BigDecimal(text.to_s))
    snapped = exact.rationalize(SNAP_TOLERANCE)
    snapped.positive? ? snapped : exact
  end

  def self.decimal(quantity, places = MAX_DECIMALS)
    quantity = quantity.to_r
    (BigDecimal(quantity.numerator) / quantity.denominator).round(places, :half_up)
  end

  # Decimal text without trailing zeros, such as "8.667" or "400".
  def self.decimal_text(value)
    return if value.nil?

    text = BigDecimal(value.to_s).to_s("F")
    text.delete_suffix(".0")
  end
end
