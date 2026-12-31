// Nội dung trang chính sách, mở bằng #/policy/<slug>. Nội dung phải khớp với mục Câu hỏi thường gặp.
export const POLICIES = {
  "bao-hanh": {
    title: "Chính sách bảo hành",
    sections: [
      { heading: "Thời hạn", text: "Sản phẩm do nét. bán ra là hàng chính hãng, bảo hành 12 tháng tính từ ngày nhận hàng." },
      { heading: "Nơi bảo hành", text: "Bạn có thể mang máy đến trung tâm bảo hành ủy quyền của hãng trên toàn quốc hoặc cửa hàng nét. gần nhất." },
      { heading: "Không áp dụng", text: "Máy rơi vỡ, vào nước, cháy nổ do nguồn điện hoặc đã bị tháo sửa ở nơi không được ủy quyền." },
    ],
  },
  "doi-tra": {
    title: "Chính sách đổi trả 30 ngày",
    sections: [
      { heading: "Điều kiện", text: "Trong 30 ngày đầu kể từ khi nhận hàng, nếu máy có lỗi phần cứng do nhà sản xuất, nét. đổi máy mới cùng mẫu và màu, không thu thêm phí." },
      { heading: "Cần chuẩn bị", text: "Mã đơn hàng, máy cùng đầy đủ hộp và phụ kiện đi kèm." },
      { heading: "Cách thực hiện", text: "Gọi hotline hoặc đến cửa hàng để được kiểm tra máy trước khi đổi." },
    ],
  },
  "giao-hang": {
    title: "Giao hàng và thanh toán",
    sections: [
      { heading: "Phí giao hàng", text: "Giao tiêu chuẩn được miễn phí. Giao nhanh 2 giờ trong nội thành có phí 30.000₫, chọn ở bước thanh toán." },
      { heading: "Thanh toán", text: "Bạn có thể trả tiền mặt khi nhận hàng (COD) hoặc chuyển khoản bằng mã QR. Đơn chuyển khoản quá hạn thanh toán ghi trên đơn sẽ tự hủy." },
      { heading: "Hủy đơn", text: "Bạn tự hủy được đơn trong mục Đơn hàng của tôi khi cửa hàng chưa xử lý và bạn chưa thanh toán." },
    ],
  },
  "dieu-khoan": {
    title: "Điều khoản sử dụng",
    sections: [
      { heading: "Tài khoản", text: "Bạn cần tài khoản để đặt hàng và chịu trách nhiệm giữ kín mật khẩu của mình." },
      { heading: "Giá và tồn kho", text: "Giá áp dụng là giá tại thời điểm đặt hàng thành công. Nếu sản phẩm vừa hết hàng, website sẽ báo trước khi tạo đơn." },
      { heading: "Đánh giá", text: "Chỉ khách đã nhận hàng mới đánh giá được sản phẩm. Cửa hàng có thể gỡ nội dung xúc phạm hoặc quảng cáo." },
    ],
  },
  "bao-mat": {
    title: "Chính sách bảo mật",
    sections: [
      { heading: "Thông tin thu thập", text: "Họ tên, số điện thoại, email (nếu bạn nhập), địa chỉ nhận hàng và lịch sử đơn hàng." },
      { heading: "Mục đích", text: "Xử lý đơn, giao hàng, bảo hành và trả lời câu hỏi của bạn. Số điện thoại của bạn không hiển thị công khai trên website." },
      { heading: "Quyền của bạn", text: "Bạn tự sửa thông tin và địa chỉ trong trang tài khoản, hoặc gọi hotline để yêu cầu xóa tài khoản." },
    ],
  },
};

export const STORES_SLUG = "cua-hang";
