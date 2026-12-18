(line_comment) @comment
(block_comment) @comment
(string_literal) @string
(multiline_string_literal) @string
(character_literal) @string
(escape_sequence) @string.escape
(number_literal) @number
(float_literal) @number
(annotation) @attribute
(function_declaration name: (identifier) @function)
(call_expression (identifier) @function)
(call_expression (navigation_expression (identifier) @function .))
(class_declaration name: (identifier) @type)
(object_declaration name: (identifier) @type)
(user_type (identifier) @type)
(parameter (identifier) @variable.parameter)
(class_parameter (identifier) @variable.parameter)
(import "import" @keyword)
(package_header "package" @keyword)
["fun" "val" "var" "class" "interface" "object" "return" "if" "else" "when" "for" "while" "do" "try" "catch" "finally" "throw" "is" "in" "as" "this" "super" "constructor" "init" "companion" "typealias" "by" "get" "set"] @keyword
(visibility_modifier) @keyword
(class_modifier) @keyword
(function_modifier) @keyword
(member_modifier) @keyword
(inheritance_modifier) @keyword
(property_modifier) @keyword
(parameter_modifier) @keyword
["+" "-" "*" "/" "%" "=" "==" "!=" "<" ">" "<=" ">=" "&&" "||" "!" "?:" "->" "::" ".." "?." "+=" "-=" "*=" "/="] @operator
