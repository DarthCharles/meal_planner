require "test_helper"

class QuantityTest < ActiveSupport::TestCase
  test "parses integers, decimals, fractions, and glyphs to exact rationals" do
    {
      "2" => 2, 2 => 2, "0.125" => Rational(1, 8), ".5" => Rational(1, 2), 0.5 => Rational(1, 2),
      BigDecimal("1.5") => Rational(3, 2), "1/3" => Rational(1, 3), "1 1/2" => Rational(3, 2),
      "⅓" => Rational(1, 3), "1⅛" => Rational(9, 8), "2 ⅞" => Rational(23, 8), " 4/3 " => Rational(4, 3)
    }.each { |input, expected| assert_equal expected, Quantity.parse(input), input.inspect }
  end

  test "rejects zero, negatives, extra decimals, large denominators, and values above the bound" do
    [0, "0", "-1", "0.1234567", "1/0", "1/1001", "½½", "1,5", "abc", "", nil, true, [], Float::INFINITY,
      Quantity::MAXIMUM + 1, "1e3"].each do |input|
      assert_nil Quantity.parse(input), input.inspect
    end
    assert_equal Quantity::MAXIMUM, Quantity.parse(Quantity::MAXIMUM.to_s)
  end

  test "formats whole numbers, terminating decimals, and other fractions" do
    assert_equal "2", Quantity.format(Rational(2))
    assert_equal "0.125", Quantity.format(Rational(1, 8))
    assert_equal "2.5", Quantity.format(Rational(5, 2))
    assert_equal "1/3", Quantity.format(Rational(1, 3))
    assert_equal "4/3", Quantity.format(Rational(4, 3))
    assert_equal Rational(1, 3) * 3, Quantity.parse(Quantity.format(Rational(1, 3))) * 3
  end

  test "formatted quantities parse back to the same rational" do
    [Rational(1, 3), Rational(2, 3), Rational(5, 4), Rational(1, 8), Rational(7, 2), Rational(9, 8), Rational(1, 1000),
      Rational(250), Quantity::MAXIMUM].each do |quantity|
      assert_equal quantity, Quantity.parse(Quantity.format(quantity)), quantity.inspect
    end
  end

  test "imports stored decimals as the simplest nearby fraction" do
    assert_equal Rational(1, 3), Quantity.from_decimal("0.333333")
    assert_equal Rational(2, 3), Quantity.from_decimal("0.666667")
    assert_equal Rational(17, 20), Quantity.from_decimal("0.85")
    assert_equal Rational(1, 10_000), Quantity.from_decimal("0.0001")
  end

  test "decimal text drops trailing zeros" do
    assert_equal "400", Quantity.decimal_text(BigDecimal("400.000"))
    assert_equal "8.667", Quantity.decimal_text(BigDecimal("8.667"))
    assert_nil Quantity.decimal_text(nil)
  end
end
