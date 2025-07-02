package svg

public class Character {
    public static func isLetter(str: String): Bool {
        let reg: Regex = Regex("^[a-zA-Z]*$")
        if (reg.matcher(str).fullMatch().isSome()) {
            return true
        }
        return false
    }
}
